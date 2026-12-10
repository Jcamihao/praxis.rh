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
import {
  classificarValidade,
  validadeValida,
  type SituacaoValidade,
} from '../documentos/validade';
import { LinkCandidatoService } from '../links/link-candidato.service';
import { PessoasService } from '../pessoas/pessoas.service';
import { diaCivil } from '../comum/datas';
import { diaComoData } from '../pessoas/regras';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { AdmissoesService } from './admissoes.service';
import { type AdmissaoDetalheDto } from './dto';
import { ESTADOS_FINAIS, type StatusDocumento } from './estado-admissao';
import { type AdmissaoEmJogo, recalcularEstado } from './recalcular-estado';
import { travarAdmissao } from './trava-admissao';

type Tx = Prisma.TransactionClient;
type Transicao = {
  destino: StatusDocumento;
  origens: StatusDocumento[];
  acao: 'APROVOU' | 'MARCOU_ILEGIVEL';
};
type ArquivoLido = { bytes: Buffer; mime: string };

// Trava a admissao e recusa se ela ja esta em estado final (ESTADOS_FINAIS). Devolve o estado sob o lock.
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
    select: {
      id: true,
      status: true,
      arquivoId: true,
      mime: true,
      enviadoEm: true,
      tipo: true,
      validade: true,
    },
  });
  if (!documento) throw new NotFoundException('nao encontrado');
  return documento;
}

// Trava a admissao; so recusa CANCELADA (a validade vale em qualquer outro estado).
async function travarAdmissaoNaoCancelada(
  tx: Tx,
  escritorioId: string,
  admissaoId: string,
): Promise<void> {
  const status = await travarAdmissao(tx, escritorioId, admissaoId);
  if (status === 'CANCELADA') throw new ConflictException('admissao cancelada');
}

export type ReciboValidade = {
  documentoId: string;
  tipo: string;
  validade: string | null;
  diasRestantes: number | null;
  situacao: SituacaoValidade | null;
};

function mesmoDia(atual: Date | null, novo: Date | null): boolean {
  return (atual?.getTime() ?? null) === (novo?.getTime() ?? null);
}

function motivoRecusa(atual: string, destino: StatusDocumento): string {
  return atual === 'APROVADO' && destino === 'APROVADO'
    ? 'documento ja aprovado'
    : 'documento nao esta para conferir';
}

@Injectable()
export class ConferenciaService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly auditoria: AuditoriaService,
    private readonly pessoas: PessoasService,
    private readonly links: LinkCandidatoService,
    private readonly admissoes: AdmissoesService,
    @Inject(ARMAZENAMENTO_DOCUMENTO)
    private readonly armazenamento: ArmazenamentoDocumento,
  ) {}

  // Aprova um documento ENVIADO. Devolve o detalhe lido na mesma transacao (recibo do que foi gravado).
  aprovar(
    escritorioId: string,
    usuarioId: string,
    admissaoId: string,
    documentoId: string,
    validade?: string | null,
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
      validade,
    );
  }

  // Marca um documento como ilegivel: o candidato precisa reenviar.
  marcarIlegivel(
    escritorioId: string,
    usuarioId: string,
    admissaoId: string,
    documentoId: string,
    validade?: string | null,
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
      validade,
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

  // Cancela a admissao e revoga todos os links vigentes. Estado final (ESTADOS_FINAIS): 409.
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
        return this.admissoes.lerDetalhe(tx, escritorioId, admissaoId);
      },
      { usuarioId },
    );
  }

  // Corrige ou preenche a validade de documento APROVADO. Nao muda status, estado da admissao nem a
  // conferencia (conferidoPor/conferidoEm). Valor igual ao atual: sem UPDATE e sem auditoria.
  definirValidade(
    escritorioId: string,
    usuarioId: string,
    admissaoId: string,
    documentoId: string,
    validade: string | null,
  ): Promise<ReciboValidade> {
    return this.tenant.run(
      escritorioId,
      async (tx) => {
        await travarAdmissaoNaoCancelada(tx, escritorioId, admissaoId);
        const documento = await lerDocumentoDaAdmissao(
          tx,
          escritorioId,
          admissaoId,
          documentoId,
        );
        if (documento.status !== 'APROVADO') {
          throw new UnprocessableEntityException('documento nao aprovado');
        }
        const validadeNova = validadeDaConferencia(
          documento,
          validade,
          new Date(),
        );
        if (!mesmoDia(documento.validade, validadeNova)) {
          const { count } = await tx.documentoEnviado.updateMany({
            where: {
              id: documentoId,
              escritorioId,
              admissaoId,
              status: 'APROVADO',
            },
            data: { validade: validadeNova },
          });
          if (count !== 1) {
            throw new ConflictException('documento nao esta para conferir');
          }
          await this.auditoria.registrar(
            tx,
            { escritorioId, usuarioId },
            'ALTEROU',
            'Admissao',
            admissaoId,
          );
        }
        return this.reciboDaValidade(tx, escritorioId, admissaoId, documentoId);
      },
      { usuarioId },
    );
  }

  // Recibo com a validade relida do banco na mesma transacao.
  private async reciboDaValidade(
    tx: Tx,
    escritorioId: string,
    admissaoId: string,
    documentoId: string,
  ): Promise<ReciboValidade> {
    const linha = await lerDocumentoDaAdmissao(
      tx,
      escritorioId,
      admissaoId,
      documentoId,
    );
    const validade = linha.validade ? diaCivil(linha.validade) : null;
    if (validade === null) {
      return {
        documentoId,
        tipo: linha.tipo,
        validade: null,
        diasRestantes: null,
        situacao: null,
      };
    }
    const { diasRestantes, situacao } = classificarValidade(
      validade,
      new Date(),
    );
    return { documentoId, tipo: linha.tipo, validade, diasRestantes, situacao };
  }

  private conferirDocumento(
    escritorioId: string,
    usuarioId: string,
    admissaoId: string,
    documentoId: string,
    transicao: Transicao,
    validade: string | null | undefined,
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
        const validadeNova =
          validade === undefined
            ? undefined
            : validadeDaConferencia(documento, validade, new Date());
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
            ...(validadeNova === undefined ? {} : { validade: validadeNova }),
          },
        });
        if (count !== 1) {
          throw new ConflictException('documento nao esta para conferir');
        }
        await recalcularEstado(tx, this.pessoas, admissao);
        const ator = { escritorioId, usuarioId };
        await this.auditoria.registrar(
          tx,
          ator,
          transicao.acao,
          'Admissao',
          admissaoId,
        );
        if (validadeNova !== undefined) {
          await this.auditoria.registrar(
            tx,
            ator,
            'ALTEROU',
            'Admissao',
            admissaoId,
          );
        }
        return this.admissoes.lerDetalhe(tx, escritorioId, admissaoId);
      },
      { usuarioId },
    );
  }
}

type DocumentoConferido = { arquivoId: string | null; enviadoEm: Date | null };

// Validade so entra em documento com arquivo (422). null limpa; texto passa pelas regras puras (400).
function validadeDaConferencia(
  documento: DocumentoConferido,
  validade: string | null,
  agora: Date,
): Date | null {
  if (documento.arquivoId === null || documento.enviadoEm === null) {
    throw new UnprocessableEntityException('documento sem arquivo');
  }
  if (validade === null) return null;
  return diaComoData(validadeValida(validade, documento.enviadoEm, agora));
}
