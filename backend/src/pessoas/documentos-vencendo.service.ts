import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { diaCivil, hojeEmSaoPaulo } from '../comum/datas';
import {
  ateDia,
  classificarValidade,
  type SituacaoValidade,
} from '../documentos/validade';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { PessoasService } from './pessoas.service';
import { diaComoData } from './regras';
import { RELOGIO, type Relogio } from './relogio';

type Tx = Prisma.TransactionClient;

export const DIAS_PADRAO_VENCENDO = 30;
export const TETO_DOCUMENTOS_VENCENDO = 200;
export const JANELA_PERFIL_DIAS = 30;
// So documento APROVADO tem validade conferida. Enviado, ilegivel ou pendente fica fora da lista e da contagem.
export const STATUS_VENCIVEL = 'APROVADO';

// Sem CPF, e-mail nem telefone: so ids, nome, tipo e datas.
export type DocumentoVencendo = {
  vinculoId: string;
  pessoaId: string;
  pessoaNome: string;
  empresaClienteId: string;
  empresaNome: string;
  documentoId: string;
  tipo: string;
  validade: string;
  diasRestantes: number;
  situacao: SituacaoValidade;
};

export type ListaDocumentosVencendo = {
  dias: number;
  total: number;
  truncado: boolean;
  itens: DocumentoVencendo[];
};

export type ContagemVencimento = { vencidos: number; aVencer30: number };

const SELECAO = {
  id: true,
  tipo: true,
  validade: true,
  admissao: {
    select: {
      vinculo: {
        select: {
          id: true,
          pessoaId: true,
          empresaClienteId: true,
          empresa: { select: { nome: true } },
        },
      },
    },
  },
} as const;

type LinhaDocumento = Prisma.DocumentoEnviadoGetPayload<{
  select: typeof SELECAO;
}>;

// Vinculo ativo = sem desligamento, ou desligamento hoje ou depois (regra de src/pessoas/regras.ts).
function vinculoAtivo(escritorioId: string, hoje: string) {
  return {
    escritorioId,
    OR: [
      { dataDesligamento: null },
      { dataDesligamento: { gte: diaComoData(hoje) } },
    ],
  };
}

function paraItem(
  linha: LinhaDocumento,
  nomes: Map<string, string>,
  agora: Date,
): DocumentoVencendo | null {
  const vinculo = linha.admissao.vinculo;
  if (!vinculo || !linha.validade) return null;
  const validade = diaCivil(linha.validade);
  const { diasRestantes, situacao } = classificarValidade(validade, agora);
  return {
    vinculoId: vinculo.id,
    pessoaId: vinculo.pessoaId,
    pessoaNome: nomes.get(vinculo.pessoaId) ?? '',
    empresaClienteId: vinculo.empresaClienteId,
    empresaNome: vinculo.empresa.nome,
    documentoId: linha.id,
    tipo: linha.tipo,
    validade,
    diasRestantes,
    situacao,
  };
}

// Documentos que vencem e contagem por pessoa. Consumido pela rota e pelo perfil; o motor de pendencias (18) usa listar.
@Injectable()
export class DocumentosVencendoService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly pessoas: PessoasService,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  // Validade ate hoje+dias (vencidos entram: sao o mais urgente). So aprovados e vinculos ativos. Teto com total real.
  listar(escritorioId: string, dias: number): Promise<ListaDocumentosVencendo> {
    const agora = this.relogio();
    const where = {
      escritorioId,
      status: STATUS_VENCIVEL,
      validade: { lte: diaComoData(ateDia(agora, dias)) },
      admissao: {
        vinculo: {
          is: vinculoAtivo(escritorioId, hojeEmSaoPaulo(agora)),
        },
      },
    };
    return this.tenant.run(escritorioId, async (tx) => {
      // Sequencial de proposito: count e findMany no mesmo tx, sem Promise.all.
      const total = await tx.documentoEnviado.count({ where });
      const linhas = await tx.documentoEnviado.findMany({
        where,
        orderBy: [{ validade: 'asc' }, { id: 'asc' }],
        take: TETO_DOCUMENTOS_VENCENDO,
        select: SELECAO,
      });
      const pessoaIds = linhas.flatMap((l) =>
        l.admissao.vinculo ? [l.admissao.vinculo.pessoaId] : [],
      );
      const nomes = await this.pessoas.lerNomes(tx, escritorioId, [
        ...new Set(pessoaIds),
      ]);
      const itens = linhas.flatMap((l) => {
        const item = paraItem(l, nomes, agora);
        return item ? [item] : [];
      });
      return { dias, total, truncado: total > linhas.length, itens };
    });
  }

  // Perfil da pessoa: vencidos e a vencer em 30 dias (hoje incluso), so aprovados dos vinculos ativos dela.
  async contagemDaPessoa(
    tx: Tx,
    escritorioId: string,
    pessoaId: string,
    agora: Date,
  ): Promise<ContagemVencimento> {
    const diaHoje = hojeEmSaoPaulo(agora);
    const hoje = diaComoData(diaHoje);
    const limite = diaComoData(ateDia(agora, JANELA_PERFIL_DIAS));
    const base = {
      escritorioId,
      status: STATUS_VENCIVEL,
      admissao: {
        vinculo: {
          is: { ...vinculoAtivo(escritorioId, diaHoje), pessoaId },
        },
      },
    };
    // Sequencial, como na listagem.
    const vencidos = await tx.documentoEnviado.count({
      where: { ...base, validade: { lt: hoje } },
    });
    const aVencer30 = await tx.documentoEnviado.count({
      where: { ...base, validade: { gte: hoje, lte: limite } },
    });
    return { vencidos, aVencer30 };
  }
}
