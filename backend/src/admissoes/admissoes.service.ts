import {
  hojeEmSaoPaulo,
  mesEmSaoPaulo,
  numeroDoDia,
  semanaEmSaoPaulo,
} from '../comum/datas';
import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { diaCivil } from '../comum/datas';
import { ModelosService } from '../modelos/modelos.service';
import { type DadosPessoa, PessoasService } from '../pessoas/pessoas.service';
import { LinkCandidatoService } from '../links/link-candidato.service';
import { MensagensService } from '../mensageria/mensagens.service';
import {
  ASSUNTO_LEMBRETE,
  ASSUNTO_LINK,
  corpoLembrete,
  corpoLink,
} from './email-admissao';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import {
  type AdmissaoDetalheDto,
  type AdmissaoPainelDto,
  type BuscarAdmissoesDto,
  type CriadaDto,
  type CriarAdmissaoDto,
  type DocumentoDetalheDto,
  type EstadoEmailLink,
  type IndicadoresAdmissoesDto,
  type IndicadoresTempoDto,
  type LinkDto,
  type ListarAdmissoesDto,
  type PessoaDetalheDto,
  type ResultadoBuscaAdmissoesDto,
  type ResultadoLembreteEmail,
} from './dto';
import {
  ESTADOS_ABERTOS,
  ESTADOS_FINAIS,
  type DocumentoResumo,
  type StatusAdmissao,
  type StatusDocumento,
} from './estado-admissao';
import { combinaTermo, TETO_BUSCA } from './busca';
import { DIAS_VENCIMENTO, faixaComecaAte, montarItemPainel } from './painel';
import {
  corteJanelaTempo,
  corteSemAbrirLink,
  LIMITE_AMOSTRA_TEMPO,
  medianaDeDias,
  paresCompletos,
} from './tempo-admissao';
import { travarAdmissao } from './trava-admissao';

type Tx = Prisma.TransactionClient;

// O que o e-mail do link/lembrete precisa saber sobre o candidato (saida da transacao; o envio
// acontece depois do commit porque MensagensService abre a propria transacao).
type CandidatoEmail = {
  email: string;
  nome: string;
  cargo: string;
  token: string;
  expiraEm: Date;
};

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
  exportadoEm: true,
  _count: { select: { links: true } },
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
      validade: true,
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

function filtroPorStatus(escritorioId: string, status?: StatusAdmissao) {
  return { escritorioId, ...(status ? { status } : {}) };
}

type LinhaPainelBanco = {
  id: string;
  cargo: string;
  dataInicio: Date;
  status: string;
  empresa: { nome: string };
  documentos: { obrigatorio: boolean; status: string }[];
};

function paraItemPainel(
  linha: LinhaPainelBanco,
  pessoaNome: string,
  agora: Date,
): AdmissaoPainelDto {
  return montarItemPainel(
    {
      id: linha.id,
      cargo: linha.cargo,
      dataInicio: linha.dataInicio,
      status: linha.status as StatusAdmissao,
      empresaNome: linha.empresa.nome,
      pessoaNome,
      documentos: resumoDocumentos(linha.documentos),
    },
    agora,
  );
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
  validade: Date | null;
}): DocumentoDetalheDto {
  return {
    id: doc.id,
    tipo: doc.tipo,
    obrigatorio: doc.obrigatorio,
    status: doc.status as StatusDocumento,
    mime: doc.mime,
    tamanho: doc.tamanho,
    enviadoEm: doc.enviadoEm ? doc.enviadoEm.toISOString() : null,
    validade: doc.validade ? diaCivil(doc.validade) : null,
  };
}

@Injectable()
export class AdmissoesService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly auditoria: AuditoriaService,
    private readonly modelos: ModelosService,
    private readonly pessoas: PessoasService,
    private readonly links: LinkCandidatoService,
    private readonly mensagens: MensagensService,
  ) {}

  // Admissao, documentos (um PENDENTE por item do modelo), link e auditoria: uma transacao.
  // Com `email`, salva o e-mail na Pessoa e enfileira o link (sem esperar o envio: o request
  // nao depende do Resend; emailLink informa o que aconteceu na fila).
  async criar(
    escritorioId: string,
    usuarioId: string,
    dto: CriarAdmissaoDto,
  ): Promise<CriadaDto> {
    const dataInicio = dataInicioValida(dto.dataInicio);
    const criada = await this.tenant.run(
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
        let candidato: CandidatoEmail | null = null;
        if (dto.email) {
          const emailNormalizado = dto.email.trim().toLowerCase();
          const atualizada = await tx.pessoa.update({
            where: { id: dto.pessoaId },
            data: {
              email: this.pessoas.cifrarEmail(
                escritorioId,
                dto.pessoaId,
                emailNormalizado,
              ),
            },
            select: { nome: true },
          });
          candidato = {
            email: emailNormalizado,
            nome: this.pessoas.decifrarNome(
              escritorioId,
              dto.pessoaId,
              atualizada.nome,
            ),
            cargo: dto.cargo,
            token: link.token,
            expiraEm: link.expiraEm,
          };
        }
        return {
          id: admissao.id,
          token: link.token,
          linkExpiraEm: link.expiraEm.toISOString(),
          candidato,
        };
      },
      { usuarioId },
    );
    if (!criada.candidato) {
      return {
        id: criada.id,
        token: criada.token,
        linkExpiraEm: criada.linkExpiraEm,
        emailLink: 'SEM_EMAIL',
      };
    }
    const emailLink = await this.enviarLink(
      escritorioId,
      usuarioId,
      criada.candidato,
      false,
    );
    return {
      id: criada.id,
      token: criada.token,
      linkExpiraEm: criada.linkExpiraEm,
      emailLink,
    };
  }

  // Link novo revoga o anterior. Admissao em estado final (ESTADOS_FINAIS) nao recebe link (409).
  // enviarEmail: true manda o link NOVO por e-mail e espera a tentativa (o link anterior foi
  // revogado, entao o e-mail antigo enviado hoje nao vale: SEM dedupe aqui).
  async novoLink(
    escritorioId: string,
    usuarioId: string,
    admissaoId: string,
    opcoes?: { enviarEmail?: boolean },
  ): Promise<LinkDto> {
    const r = await this.tenant.run(
      escritorioId,
      async (tx) => {
        const status = await travarAdmissao(tx, escritorioId, admissaoId);
        if (ESTADOS_FINAIS.includes(status)) {
          throw new ConflictException('admissao fechada');
        }
        const link = await this.links.criar(
          tx,
          { escritorioId, usuarioId },
          admissaoId,
          new Date(),
        );
        let candidato: CandidatoEmail | null = null;
        if (opcoes?.enviarEmail) {
          const ad = await tx.admissao.findUnique({
            where: { id: admissaoId },
            select: {
              cargo: true,
              pessoa: { select: { id: true, nome: true, email: true } },
            },
          });
          const email =
            ad &&
            this.pessoas.lerEmail(escritorioId, ad.pessoa.id, ad.pessoa.email);
          if (email) {
            candidato = {
              email,
              nome: this.pessoas.decifrarNome(
                escritorioId,
                ad.pessoa.id,
                ad.pessoa.nome,
              ),
              cargo: ad.cargo,
              token: link.token,
              expiraEm: link.expiraEm,
            };
          }
        }
        return {
          base: {
            token: link.token,
            linkExpiraEm: link.expiraEm.toISOString(),
          },
          pediuEmail: opcoes?.enviarEmail === true,
          candidato,
        };
      },
      { usuarioId },
    );
    if (!r.pediuEmail) return r.base;
    if (!r.candidato) return { ...r.base, emailLink: 'SEM_EMAIL' };
    const emailLink = await this.enviarLink(
      escritorioId,
      usuarioId,
      r.candidato,
      true,
    );
    return { ...r.base, emailLink };
  }

  // POST /admissoes/:id/lembrar: cobra documentos pendentes por e-mail ao candidato.
  // Regras: config ativa (422 se nao); um lembrete por dia (dedupe pela fila); intervalo
  // repetirACadaDias entre tentativas reais (422); admissao finalizada 409. Gera link novo
  // (o token anterior so existe em hash: nao da para reusar o link vigente) e grava a
  // tentativa em LembreteAdmissaoEnviado (canal EMAIL) seja qual for o resultado.
  async lembrar(
    escritorioId: string,
    usuarioId: string,
    admissaoId: string,
  ): Promise<{ email: ResultadoLembreteEmail }> {
    const hoje = hojeEmSaoPaulo();
    type Plano =
      | { sai: ResultadoLembreteEmail; envia?: undefined }
      | { sai?: undefined; envia: CandidatoEmail & { pendentes: number } };
    const plano = await this.tenant.run<Plano>(
      escritorioId,
      async (tx) => {
        const status = await travarAdmissao(tx, escritorioId, admissaoId);
        if (ESTADOS_FINAIS.includes(status)) {
          throw new ConflictException('admissao fechada');
        }
        const config = await tx.configLembreteAdmissao.findUnique({
          where: { escritorioId },
          select: { ativo: true, repetirACadaDias: true },
        });
        if (!config || !config.ativo) {
          throw new UnprocessableEntityException(
            'lembretes desativados para este escritorio',
          );
        }
        const jaHoje = await tx.mensagemEmail.findFirst({
          where: {
            escritorioId,
            origem: 'LEMBRETE_ADMISSAO',
            referenciaId: admissaoId,
            diaChave: hoje,
          },
          select: { id: true },
        });
        if (jaHoje) return { sai: 'JA_ENVIADO_HOJE' as const };
        const ultimo = await tx.lembreteAdmissaoEnviado.findFirst({
          where: {
            escritorioId,
            admissaoId,
            canal: 'EMAIL',
            resultado: { in: ['ENVIADO', 'FALHA', 'PENDENTE'] },
          },
          orderBy: { enviadoEm: 'desc' },
          select: { enviadoEm: true },
        });
        if (ultimo) {
          const diasDesde =
            numeroDoDia(hoje) - numeroDoDia(hojeEmSaoPaulo(ultimo.enviadoEm));
          if (diasDesde < config.repetirACadaDias) {
            throw new UnprocessableEntityException('intervalo entre lembretes');
          }
        }
        const ad = await tx.admissao.findUnique({
          where: { id: admissaoId },
          select: {
            cargo: true,
            pessoa: { select: { id: true, nome: true, email: true } },
          },
        });
        const email =
          ad &&
          this.pessoas.lerEmail(escritorioId, ad.pessoa.id, ad.pessoa.email);
        if (!email) return { sai: 'SEM_EMAIL' as const };
        const pendentes = await tx.documentoEnviado.count({
          where: { admissaoId, escritorioId, status: 'PENDENTE' },
        });
        const link = await this.links.criar(
          tx,
          { escritorioId, usuarioId },
          admissaoId,
          new Date(),
        );
        return {
          envia: {
            email,
            nome: this.pessoas.decifrarNome(
              escritorioId,
              ad.pessoa.id,
              ad.pessoa.nome,
            ),
            cargo: ad.cargo,
            token: link.token,
            expiraEm: link.expiraEm,
            pendentes,
          },
        };
      },
      { usuarioId },
    );
    if (plano.sai !== undefined) return { email: plano.sai };
    const envio = await this.mensagens
      .encaminhar(escritorioId, usuarioId, {
        origem: 'LEMBRETE_ADMISSAO',
        destinatario: plano.envia.email,
        assunto: ASSUNTO_LEMBRETE,
        corpo: corpoLembrete(plano.envia),
        referenciaId: admissaoId,
        diaChave: hoje,
        aguardar: true,
      })
      .catch(() => ({ id: '', estado: 'FALHA' as const }));
    const email: ResultadoLembreteEmail =
      envio.estado === 'ENVIADA' ? 'ENVIADO' : envio.estado;
    await this.tenant.run(
      escritorioId,
      (tx) =>
        tx.lembreteAdmissaoEnviado.create({
          data: {
            escritorioId,
            admissaoId,
            descricao: 'lembrete de documentos pendentes',
            canal: 'EMAIL',
            resultado: email,
          },
        }),
      { usuarioId },
    );
    return { email };
  }

  // Encaminha o link pela fila sem deixar a falha do e-mail derrubar a acao de negocio.
  private async enviarLink(
    escritorioId: string,
    usuarioId: string,
    candidato: CandidatoEmail,
    aguardar: boolean,
  ): Promise<EstadoEmailLink> {
    try {
      const r = await this.mensagens.encaminhar(escritorioId, usuarioId, {
        origem: 'ADMISSAO_LINK',
        destinatario: candidato.email,
        assunto: ASSUNTO_LINK,
        corpo: corpoLink(candidato),
        aguardar,
      });
      return r.estado === 'ENVIADA' ? 'ENVIADO' : r.estado;
    } catch {
      return 'FALHA';
    }
  }

  listar(
    escritorioId: string,
    consulta: ListarAdmissoesDto,
  ): Promise<{ itens: AdmissaoPainelDto[]; total: number }> {
    const { inicio, fim } = faixaComecaAte(new Date(), DIAS_VENCIMENTO);
    const base = filtroPorStatus(escritorioId, consulta.status);
    const abertas = { in: [...ESTADOS_ABERTOS] };
    const especial: Prisma.AdmissaoWhereInput =
      consulta.filtro === 'abertas'
        ? { status: abertas }
        : consulta.filtro === 'em7'
          ? { status: abertas, dataInicio: { gte: inicio, lte: fim } }
          : consulta.filtro === 'conferir'
            ? { status: abertas, documentos: { some: { status: 'ENVIADO' } } }
            : consulta.filtro === 'atrasadas'
              ? { status: abertas, dataInicio: { lt: inicio } }
              : {};
    const filtro: Prisma.AdmissaoWhereInput = consulta.filtro
      ? { ...base, AND: especial }
      : base;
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
        itens.push(paraItemPainel(linha, pessoa.nome, agora));
      }
      return { itens, total };
    });
  }

  // Le as mais recentes (ate o teto), filtra por nome do candidato ou da empresa e pagina o filtrado.
  // O teto vem do servico, nunca do cliente: o padrao e TETO_BUSCA.
  buscar(
    escritorioId: string,
    consulta: BuscarAdmissoesDto,
    teto: number = TETO_BUSCA,
  ): Promise<ResultadoBuscaAdmissoesDto> {
    return this.tenant.run(escritorioId, async (tx) => {
      const linhas = await tx.admissao.findMany({
        where: filtroPorStatus(escritorioId, consulta.status),
        orderBy: [{ criadoEm: 'desc' }, { id: 'desc' }],
        take: teto,
        select: SELECAO_PAINEL,
      });
      const nomes = await this.pessoas.lerNomes(
        tx,
        escritorioId,
        linhas.map((linha) => linha.pessoaId),
      );
      const achadas: { linha: LinhaPainelBanco; pessoaNome: string }[] = [];
      for (const linha of linhas) {
        const pessoaNome = nomes.get(linha.pessoaId);
        if (pessoaNome === undefined)
          throw new NotFoundException('nao encontrado');
        if (combinaTermo(consulta.termo, pessoaNome, linha.empresa.nome)) {
          achadas.push({ linha, pessoaNome });
        }
      }
      const agora = new Date();
      const inicio = (consulta.pagina - 1) * consulta.limite;
      const pagina = achadas.slice(inicio, inicio + consulta.limite);
      return {
        itens: pagina.map(({ linha, pessoaNome }) =>
          paraItemPainel(linha, pessoaNome, agora),
        ),
        total: achadas.length,
        limitado: linhas.length === teto,
      };
    });
  }

  obter(escritorioId: string, id: string): Promise<AdmissaoDetalheDto> {
    return this.tenant.run(escritorioId, (tx) =>
      this.lerDetalhe(tx, escritorioId, id),
    );
  }

  // Inicio de admissoes: contagens no banco e no maximo oito nomes decifrados.
  inicio(escritorioId: string, agora: Date = new Date()) {
    const { inicio, fim } = faixaComecaAte(agora, DIAS_VENCIMENTO);
    const abertas = { escritorioId, status: { in: [...ESTADOS_ABERTOS] } };
    const mes = mesEmSaoPaulo(agora);
    const semana = semanaEmSaoPaulo(agora);
    return this.tenant.run(escritorioId, async (tx) => {
      const [
        total,
        qtdAbertas,
        emSeteDias,
        conferir,
        atrasadas,
        fila,
        estados,
        porEmpresa,
        atrasadasPorEmpresa,
        exportadasSemana,
        tempo,
      ] = await Promise.all([
        tx.admissao.count({ where: { escritorioId } }),
        tx.admissao.count({ where: abertas }),
        tx.admissao.count({
          where: { ...abertas, dataInicio: { gte: inicio, lte: fim } },
        }),
        tx.admissao.count({
          where: { ...abertas, documentos: { some: { status: 'ENVIADO' } } },
        }),
        tx.admissao.count({
          where: { ...abertas, dataInicio: { lt: inicio } },
        }),
        tx.admissao.findMany({
          where: abertas,
          orderBy: [{ dataInicio: 'asc' }, { id: 'asc' }],
          take: 8,
          select: SELECAO_PAINEL,
        }),
        tx.admissao.groupBy({
          by: ['status'],
          where: { escritorioId, criadoEm: { gte: mes.inicio, lt: mes.fim } },
          _count: { _all: true },
        }),
        tx.admissao.groupBy({
          by: ['empresaClienteId'],
          where: abertas,
          _count: { _all: true },
        }),
        tx.admissao.groupBy({
          by: ['empresaClienteId'],
          where: { ...abertas, dataInicio: { lt: inicio } },
          _count: { _all: true },
        }),
        tx.admissao.count({
          where: {
            escritorioId,
            status: 'EXPORTADA',
            exportadoEm: { gte: semana.inicio, lt: semana.fim },
          },
        }),
        this.indicadoresTempo(tx, escritorioId, agora),
      ]);
      const nomes = await this.pessoas.lerNomes(
        tx,
        escritorioId,
        fila.map((item) => item.pessoaId),
      );
      const empresas = await tx.empresaCliente.findMany({
        where: {
          escritorioId,
          id: { in: porEmpresa.map((item) => item.empresaClienteId) },
        },
        select: { id: true, nome: true },
      });
      const nomesEmpresa = new Map(
        empresas.map((item) => [item.id, item.nome]),
      );
      const atrasos = new Map(
        atrasadasPorEmpresa.map((item) => [
          item.empresaClienteId,
          item._count._all,
        ]),
      );
      return {
        total,
        exportadasSemana,
        indicadores: {
          abertas: qtdAbertas,
          comecamEm7Dias: emSeteDias,
          comDocumentoParaConferir: conferir,
          atrasadas,
          ...tempo,
        },
        fila: fila.map((item) => {
          const nome = nomes.get(item.pessoaId);
          if (nome === undefined) throw new NotFoundException('nao encontrado');
          return paraItemPainel(item, nome, agora);
        }),
        estados: estados.map((item) => ({
          status: item.status,
          total: item._count._all,
        })),
        empresas: porEmpresa
          .map((item) => ({
            id: item.empresaClienteId,
            nome: nomesEmpresa.get(item.empresaClienteId) ?? '',
            abertas: item._count._all,
            atrasadas: atrasos.get(item.empresaClienteId) ?? 0,
          }))
          .sort(
            (a, b) =>
              b.atrasadas - a.atrasadas ||
              b.abertas - a.abertas ||
              a.nome.localeCompare(b.nome),
          ),
      };
    });
  }

  // Indicadores do topo do painel, sobre todas as linhas do escritorio (docs/CONTRATO-INDICADORES.md).
  // abertas: fora dos estados finais; comecamEm7Dias: aberta com inicio entre hoje e hoje+7
  // no calendario de Sao Paulo; paraConferir: documentos ENVIADO em admissao aberta.
  // Contagem pura: nao decifra dado pessoal, nao precisa de auditoria nem de usuarioId.
  indicadores(
    escritorioId: string,
    agora: Date = new Date(),
  ): Promise<IndicadoresAdmissoesDto> {
    const { inicio, fim } = faixaComecaAte(agora, DIAS_VENCIMENTO);
    const abertas = { escritorioId, status: { in: [...ESTADOS_ABERTOS] } };
    return this.tenant.run(escritorioId, async (tx) => {
      const [qtdAbertas, qtdComecam, qtdParaConferir] = await Promise.all([
        tx.admissao.count({ where: abertas }),
        tx.admissao.count({
          where: { ...abertas, dataInicio: { gte: inicio, lte: fim } },
        }),
        tx.documentoEnviado.count({
          where: {
            escritorioId,
            status: 'ENVIADO',
            admissao: { status: { in: [...ESTADOS_ABERTOS] } },
          },
        }),
      ]);
      return {
        abertas: qtdAbertas,
        comecamEm7Dias: qtdComecam,
        paraConferir: qtdParaConferir,
      };
    });
  }

  // Tempo mediano (janela de 30 dias) e links sem abertura. So datas e contagens: nenhum dado pessoal.
  private async indicadoresTempo(
    tx: Tx,
    escritorioId: string,
    agora: Date,
  ): Promise<IndicadoresTempoDto> {
    const [concluidas, semAbrir] = await Promise.all([
      tx.admissao.findMany({
        where: {
          escritorioId,
          completaEm: { gte: corteJanelaTempo(agora), lte: agora },
        },
        orderBy: { completaEm: 'desc' },
        take: LIMITE_AMOSTRA_TEMPO,
        select: { criadoEm: true, completaEm: true },
      }),
      tx.admissao.count({
        where: this.filtroSemAbrirLink(escritorioId, agora),
      }),
    ]);
    return {
      tempoMedianoDias: medianaDeDias(paresCompletos(concluidas)),
      semAbrirLink: semAbrir,
    };
  }

  // Aguardando candidato, nenhum link aberto e nenhum link novo nos ultimos DIAS_SEM_ABRIR_LINK dias.
  private filtroSemAbrirLink(
    escritorioId: string,
    agora: Date,
  ): Prisma.AdmissaoWhereInput {
    const corte = corteSemAbrirLink(agora);
    return {
      escritorioId,
      status: 'AGUARDANDO_CANDIDATO',
      criadoEm: { lt: corte },
      links: {
        none: {
          OR: [{ usadoEm: { not: null } }, { criadoEm: { gte: corte } }],
        },
      },
    };
  }

  // Usado por ConferenciaService para devolver o recibo do que foi gravado.
  async lerDetalhe(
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
      linksGerados: linha._count.links,
      exportadoEm: linha.exportadoEm?.toISOString() ?? null,
      pessoa: paraPessoa(pessoa),
      documentos: linha.documentos.map(paraDocumento),
    };
  }
}
