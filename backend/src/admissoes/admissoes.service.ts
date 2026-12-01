import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  ARMAZENAMENTO_DOCUMENTO,
  type ArmazenamentoDocumento,
} from '../armazenamento/armazenamento-documento';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { ModelosService } from '../modelos/modelos.service';
import { type DadosPessoa, PessoasService } from '../pessoas/pessoas.service';
import { LinkCandidatoService } from '../links/link-candidato.service';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import {
  type AdmissaoDetalheDto,
  type AdmissaoPainelDto,
  type CriadaDto,
  type CriarAdmissaoDto,
  type DocumentoDetalheDto,
  type LinkDto,
  type ListarAdmissoesDto,
  type PessoaDetalheDto,
} from './dto';
import {
  type DocumentoResumo,
  ESTADOS_FINAIS,
  type StatusAdmissao,
  type StatusDocumento,
} from './estado-admissao';
import { montarItemPainel } from './painel';
import { type AdmissaoEmJogo, recalcularEstado } from './recalcular-estado';
import { travarAdmissao } from './trava-admissao';

type Tx = Prisma.TransactionClient;
type Transicao = {
  destino: StatusDocumento;
  origens: StatusDocumento[];
  acao: 'APROVOU' | 'MARCOU_ILEGIVEL';
};
type ArquivoLido = { bytes: Buffer; mime: string };

const SELECAO_PAINEL = {
  id: true,
  cargo: true,
  dataInicio: true,
  status: true,
  pessoaId: true,
  empresa: { select: { nome: true } },
  documentos: { select: { obrigatorio: true, status: true } },
} as const;

const SELECAO_DETALHE = {
  ...SELECAO_PAINEL,
  empresaClienteId: true,
  documentos: {
    orderBy: { tipo: 'asc' },
    select: {
      id: true,
      tipo: true,
      obrigatorio: true,
      status: true,
      mime: true,
      tamanho: true,
      enviadoEm: true,
    },
  },
} as const;

// O formato AAAA-MM-DD ja veio do DTO (400). Aqui: a data existe no calendario (2026-02-30 = 422).
function dataInicioValida(valor: string): Date {
  const data = new Date(`${valor}T00:00:00Z`);
  if (
    Number.isNaN(data.getTime()) ||
    data.toISOString().slice(0, 10) !== valor
  ) {
    throw new UnprocessableEntityException('data invalida');
  }
  return data;
}

// Empresa e pessoa precisam ser do mesmo escritorio (a RLS ja esconde; o WHERE e defesa extra).
async function conferirVinculos(
  tx: Tx,
  escritorioId: string,
  dto: CriarAdmissaoDto,
): Promise<void> {
  const empresa = await tx.empresaCliente.findFirst({
    where: { id: dto.empresaClienteId, escritorioId },
    select: { id: true },
  });
  const pessoa = await tx.pessoa.findFirst({
    where: { id: dto.pessoaId, escritorioId },
    select: { id: true },
  });
  if (!empresa || !pessoa) throw new NotFoundException('nao encontrado');
}

function resumoDocumentos(
  documentos: { obrigatorio: boolean; status: string }[],
): DocumentoResumo[] {
  return documentos.map((d) => ({
    obrigatorio: d.obrigatorio,
    status: d.status as StatusDocumento,
  }));
}

function paraPessoa(dados: DadosPessoa): PessoaDetalheDto {
  return {
    id: dados.id,
    nome: dados.nome,
    cpf: dados.cpf ?? null,
    rg: dados.rg ?? null,
    nascimento: dados.nascimento ?? null,
    endereco: dados.endereco ?? null,
    telefone: dados.telefone ?? null,
  };
}

function paraDocumento(doc: {
  id: string;
  tipo: string;
  obrigatorio: boolean;
  status: string;
  mime: string | null;
  tamanho: number | null;
  enviadoEm: Date | null;
}): DocumentoDetalheDto {
  return {
    id: doc.id,
    tipo: doc.tipo,
    obrigatorio: doc.obrigatorio,
    status: doc.status as StatusDocumento,
    mime: doc.mime,
    tamanho: doc.tamanho,
    enviadoEm: doc.enviadoEm ? doc.enviadoEm.toISOString() : null,
  };
}

// Trava a admissao e recusa se ela ja esta fechada (COMPLETA ou CANCELADA). Devolve o estado sob o lock.
async function travarAdmissaoAberta(
  tx: Tx,
  escritorioId: string,
  admissaoId: string,
): Promise<AdmissaoEmJogo> {
  const status = await travarAdmissao(tx, escritorioId, admissaoId);
  if (ESTADOS_FINAIS.includes(status)) {
    throw new ConflictException('admissao fechada');
  }
  const linha = await tx.admissao.findFirst({
    where: { id: admissaoId, escritorioId },
    select: { pessoaId: true },
  });
  if (!linha) throw new NotFoundException('nao encontrado');
  return { escritorioId, admissaoId, pessoaId: linha.pessoaId, status };
}

// Documento da propria admissao: o mesmo id de outra admissao do escritorio e 404.
async function lerDocumentoDaAdmissao(
  tx: Tx,
  escritorioId: string,
  admissaoId: string,
  documentoId: string,
) {
  const documento = await tx.documentoEnviado.findFirst({
    where: { id: documentoId, admissaoId, escritorioId },
    select: { id: true, status: true, arquivoId: true, mime: true },
  });
  if (!documento) throw new NotFoundException('nao encontrado');
  return documento;
}

function motivoRecusa(atual: string, destino: StatusDocumento): string {
  return atual === 'APROVADO' && destino === 'APROVADO'
    ? 'documento ja aprovado'
    : 'documento nao esta para conferir';
}

@Injectable()
export class AdmissoesService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly auditoria: AuditoriaService,
    private readonly modelos: ModelosService,
    private readonly pessoas: PessoasService,
    private readonly links: LinkCandidatoService,
    @Inject(ARMAZENAMENTO_DOCUMENTO)
    private readonly armazenamento: ArmazenamentoDocumento,
  ) {}

  // Admissao, documentos (um PENDENTE por item do modelo), link e auditoria: uma transacao.
  async criar(
    escritorioId: string,
    usuarioId: string,
    dto: CriarAdmissaoDto,
  ): Promise<CriadaDto> {
    const dataInicio = dataInicioValida(dto.dataInicio);
    return this.tenant.run(
      escritorioId,
      async (tx) => {
        await conferirVinculos(tx, escritorioId, dto);
        const itens = await this.modelos.itensDoModelo(
          tx,
          escritorioId,
          dto.empresaClienteId,
        );
        const admissao = await tx.admissao.create({
          data: {
            escritorioId,
            empresaClienteId: dto.empresaClienteId,
            pessoaId: dto.pessoaId,
            cargo: dto.cargo,
            dataInicio,
            status: 'AGUARDANDO_CANDIDATO',
            criadoPorId: usuarioId,
          },
          select: { id: true },
        });
        await tx.documentoEnviado.createMany({
          data: itens.map((item) => ({
            escritorioId,
            admissaoId: admissao.id,
            tipo: item.tipo,
            obrigatorio: item.obrigatorio,
            status: 'PENDENTE',
          })),
        });
        const ator = { escritorioId, usuarioId };
        const link = await this.links.criar(tx, ator, admissao.id, new Date());
        await this.auditoria.registrar(
          tx,
          ator,
          'CRIOU',
          'Admissao',
          admissao.id,
        );
        return {
          id: admissao.id,
          token: link.token,
          linkExpiraEm: link.expiraEm.toISOString(),
        };
      },
      { usuarioId },
    );
  }

  // Link novo revoga o anterior. Admissao COMPLETA ou CANCELADA nao recebe link (409).
  novoLink(
    escritorioId: string,
    usuarioId: string,
    admissaoId: string,
  ): Promise<LinkDto> {
    return this.tenant.run(
      escritorioId,
      async (tx) => {
        const status = await travarAdmissao(tx, escritorioId, admissaoId);
        if (status === 'COMPLETA' || status === 'CANCELADA') {
          throw new ConflictException('admissao fechada');
        }
        const link = await this.links.criar(
          tx,
          { escritorioId, usuarioId },
          admissaoId,
          new Date(),
        );
        return { token: link.token, linkExpiraEm: link.expiraEm.toISOString() };
      },
      { usuarioId },
    );
  }

  listar(
    escritorioId: string,
    consulta: ListarAdmissoesDto,
  ): Promise<{ itens: AdmissaoPainelDto[]; total: number }> {
    const filtro = {
      escritorioId,
      ...(consulta.status ? { status: consulta.status } : {}),
    };
    return this.tenant.run(escritorioId, async (tx) => {
      const linhas = await tx.admissao.findMany({
        where: filtro,
        orderBy: [{ criadoEm: 'desc' }, { id: 'desc' }],
        skip: (consulta.pagina - 1) * consulta.limite,
        take: consulta.limite,
        select: SELECAO_PAINEL,
      });
      const total = await tx.admissao.count({ where: filtro });
      const agora = new Date();
      const itens: AdmissaoPainelDto[] = [];
      for (const linha of linhas) {
        const pessoa = await this.pessoas.ler(tx, escritorioId, linha.pessoaId);
        itens.push(
          montarItemPainel(
            {
              id: linha.id,
              cargo: linha.cargo,
              dataInicio: linha.dataInicio,
              status: linha.status as StatusAdmissao,
              empresaNome: linha.empresa.nome,
              pessoaNome: pessoa.nome,
              documentos: resumoDocumentos(linha.documentos),
            },
            agora,
          ),
        );
      }
      return { itens, total };
    });
  }

  obter(escritorioId: string, id: string): Promise<AdmissaoDetalheDto> {
    return this.tenant.run(escritorioId, (tx) =>
      this.lerDetalhe(tx, escritorioId, id),
    );
  }

  // Aprova um documento ENVIADO. Devolve o detalhe lido na mesma transacao (recibo do que foi gravado).
  aprovar(
    escritorioId: string,
    usuarioId: string,
    admissaoId: string,
    documentoId: string,
  ): Promise<AdmissaoDetalheDto> {
    return this.conferirDocumento(
      escritorioId,
      usuarioId,
      admissaoId,
      documentoId,
      {
        destino: 'APROVADO',
        origens: ['ENVIADO'],
        acao: 'APROVOU',
      },
    );
  }

  // Marca um documento como ilegivel: o candidato precisa reenviar.
  marcarIlegivel(
    escritorioId: string,
    usuarioId: string,
    admissaoId: string,
    documentoId: string,
  ): Promise<AdmissaoDetalheDto> {
    return this.conferirDocumento(
      escritorioId,
      usuarioId,
      admissaoId,
      documentoId,
      {
        destino: 'ILEGIVEL',
        origens: ['ENVIADO', 'APROVADO'],
        acao: 'MARCOU_ILEGIVEL',
      },
    );
  }

  // Bytes do arquivo do documento, com LEU_DOCUMENTO gravado na mesma transacao da leitura.
  lerArquivo(
    escritorioId: string,
    usuarioId: string,
    admissaoId: string,
    documentoId: string,
  ): Promise<ArquivoLido> {
    return this.tenant.run(
      escritorioId,
      async (tx) => {
        const documento = await lerDocumentoDaAdmissao(
          tx,
          escritorioId,
          admissaoId,
          documentoId,
        );
        const bytes =
          documento.arquivoId === null
            ? null
            : await this.armazenamento.ler(
                tx,
                escritorioId,
                documento.arquivoId,
              );
        if (bytes === null || documento.mime === null) {
          throw new NotFoundException('nao encontrado');
        }
        await this.auditoria.registrar(
          tx,
          { escritorioId, usuarioId },
          'LEU_DOCUMENTO',
          'Admissao',
          admissaoId,
        );
        return { bytes, mime: documento.mime };
      },
      { usuarioId },
    );
  }

  // Cancela a admissao e revoga todos os links vigentes. COMPLETA ou CANCELADA: 409.
  cancelar(
    escritorioId: string,
    usuarioId: string,
    admissaoId: string,
  ): Promise<AdmissaoDetalheDto> {
    return this.tenant.run(
      escritorioId,
      async (tx) => {
        await travarAdmissaoAberta(tx, escritorioId, admissaoId);
        await tx.admissao.updateMany({
          where: { id: admissaoId, escritorioId },
          data: { status: 'CANCELADA' },
        });
        const ator = { escritorioId, usuarioId };
        await this.links.revogarAtivos(tx, ator, admissaoId, new Date());
        await this.auditoria.registrar(
          tx,
          ator,
          'CANCELOU',
          'Admissao',
          admissaoId,
        );
        return this.lerDetalhe(tx, escritorioId, admissaoId);
      },
      { usuarioId },
    );
  }

  private conferirDocumento(
    escritorioId: string,
    usuarioId: string,
    admissaoId: string,
    documentoId: string,
    transicao: Transicao,
  ): Promise<AdmissaoDetalheDto> {
    return this.tenant.run(
      escritorioId,
      async (tx) => {
        const admissao = await travarAdmissaoAberta(
          tx,
          escritorioId,
          admissaoId,
        );
        const documento = await lerDocumentoDaAdmissao(
          tx,
          escritorioId,
          admissaoId,
          documentoId,
        );
        if (!transicao.origens.includes(documento.status as StatusDocumento)) {
          throw new ConflictException(
            motivoRecusa(documento.status, transicao.destino),
          );
        }
        const { count } = await tx.documentoEnviado.updateMany({
          where: {
            id: documentoId,
            escritorioId,
            status: { in: transicao.origens },
          },
          data: {
            status: transicao.destino,
            conferidoPor: usuarioId,
            conferidoEm: new Date(),
          },
        });
        if (count !== 1) {
          throw new ConflictException('documento nao esta para conferir');
        }
        await recalcularEstado(tx, this.pessoas, admissao);
        await this.auditoria.registrar(
          tx,
          { escritorioId, usuarioId },
          transicao.acao,
          'Admissao',
          admissaoId,
        );
        return this.lerDetalhe(tx, escritorioId, admissaoId);
      },
      { usuarioId },
    );
  }

  private async lerDetalhe(
    tx: Tx,
    escritorioId: string,
    id: string,
  ): Promise<AdmissaoDetalheDto> {
    const linha = await tx.admissao.findFirst({
      where: { id, escritorioId },
      select: SELECAO_DETALHE,
    });
    if (!linha) throw new NotFoundException('nao encontrado');
    const pessoa = await this.pessoas.ler(tx, escritorioId, linha.pessoaId);
    const painel = montarItemPainel(
      {
        id: linha.id,
        cargo: linha.cargo,
        dataInicio: linha.dataInicio,
        status: linha.status as StatusAdmissao,
        empresaNome: linha.empresa.nome,
        pessoaNome: pessoa.nome,
        documentos: resumoDocumentos(linha.documentos),
      },
      new Date(),
    );
    return {
      ...painel,
      empresaClienteId: linha.empresaClienteId,
      pessoa: paraPessoa(pessoa),
      documentos: linha.documentos.map(paraDocumento),
    };
  }
}
