import type { Prisma } from '@prisma/client';
import { Inject, Injectable } from '@nestjs/common';
import { diaCivil, hojeEmSaoPaulo, somarDias } from '../../../comum/datas';
import { diasNaoUteisDoEscritorio } from '../../../dp/dias-nao-uteis';
import { obrigacoesVigentes } from '../../../folha/obrigacoes-tabela';
import {
  dentroDaJanela,
  JANELA_DIAS,
  referenciasDaJanela,
  vencimentoDaObrigacao,
  vencimentosMensais,
  type Obrigacao,
  type ReferenciaMensal,
} from '../../../folha/regras/obrigacoes';
import { diaParaData } from '../../../ponto/regras/datas-banco';
import { ModulosService } from '../../../modulos/modulos.service';
import { TenantPrismaService } from '../../../prisma/tenant-prisma.service';
import { type Relogio, RELOGIO } from '../../relogio';
import { tituloDaPendencia } from '../regras-pendencia';
import type {
  CandidatoPendencia,
  ColetaPendencia,
  FontePendencia,
} from '../tipos';

// Origem OBRIGACAO_VENCENDO (item 11 dos conectores): obrigacao da tabela OBRIGACOES que vence
// nos proximos 7 dias. So roda com FOLHA ligada e so para empresa com vinculo ativo. Regras:
// - mensal (FGTS, DCTFWeb): uma pendencia por empresa e obrigacao, chave OBRIG:<empresa>:<codigo>:<AAAA-MM>
//   (AAAA-MM = competencia de referencia).
// - competencia FECHADA da empresa bloqueia so o FGTS do mes de referencia (folha fechada nao prova guia paga).
// - aviso de ferias: uma pendencia por ferias PREVISTA, chave OBRIG:<empresa>:<codigo>:<ausencia>
//   (chave por mes colidiria com duas ferias do mesmo mes).
// - vencido nao entra: so vencimento entre hoje e hoje + 7 dias.
// Titulo so com rotulo e data: sem nome de pessoa nem dado de saude.
const LIMITE_EMPRESAS = 200;
const LIMITE_GOZOS = 200;
// Antecipacao por dia nao util pode puxar o vencimento alguns dias para tras do gozo.
const MARGEM_GOZO_DIAS = 15;
const CODIGOS_BLOQUEADOS_PELO_FECHAMENTO = ['FGTS'];

export type EmpresaCompetencia = {
  empresaClienteId: string;
  ano: number;
  mes: number;
};

export type GozoPrevisto = {
  ausenciaId: string;
  vinculoId: string;
  empresaClienteId: string;
  inicio: string;
};

export type EntradaObrigacoes = {
  hoje: string;
  obrigacoes: readonly Obrigacao[];
  diasNaoUteis: readonly string[];
  empresaIds: readonly string[];
  competenciasFechadas: readonly EmpresaCompetencia[];
  gozos: readonly GozoPrevisto[];
};

@Injectable()
export class FonteObrigacaoVencendo implements FontePendencia {
  readonly origem = 'OBRIGACAO_VENCENDO' as const;
  readonly modulo = 'FOLHA' as const;

  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly modulos: ModulosService,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async coletar(escritorioId: string): Promise<ColetaPendencia> {
    const leitura = await this.tenant.run(escritorioId, (tx) =>
      this.ler(tx, escritorioId),
    );
    if (leitura === null) return { candidatos: [], completa: true };
    return {
      candidatos: candidatosDeObrigacoes(leitura.entrada),
      completa: !leitura.truncado,
    };
  }

  private async ler(
    tx: Prisma.TransactionClient,
    escritorioId: string,
  ): Promise<{ entrada: EntradaObrigacoes; truncado: boolean } | null> {
    if (!(await this.modulos.estaAtivo(tx, escritorioId, 'FOLHA'))) return null;
    const hoje = hojeEmSaoPaulo(this.relogio());
    const obrigacoes = await obrigacoesVigentes(tx, hoje);
    const diasNaoUteis = await diasNaoUteisDoEscritorio(tx, escritorioId, [
      somarDias(hoje, -10),
      somarDias(hoje, 60),
    ]);
    const empresas = await tx.empresaCliente.findMany({
      where: { escritorioId, vinculos: { some: { dataDesligamento: null } } },
      select: { id: true },
      orderBy: { id: 'asc' },
      take: LIMITE_EMPRESAS + 1,
    });
    const fechadas = await tx.competenciaFolha.findMany({
      where: {
        escritorioId,
        estado: 'FECHADA',
        OR: referenciasDaJanela(hoje).map((r) => ({ ano: r.ano, mes: r.mes })),
      },
      select: { empresaClienteId: true, ano: true, mes: true },
    });
    const gozos = await lerGozos(tx, escritorioId, hoje, obrigacoes);
    return {
      truncado: empresas.length > LIMITE_EMPRESAS || gozos.truncado,
      entrada: {
        hoje,
        obrigacoes,
        diasNaoUteis,
        empresaIds: empresas.slice(0, LIMITE_EMPRESAS).map((e) => e.id),
        competenciasFechadas: fechadas,
        gozos: gozos.itens,
      },
    };
  }
}

// Pura: decide o que vence na janela. Sem I/O, para o spec cobrir cada regra.
export function candidatosDeObrigacoes(
  entrada: EntradaObrigacoes,
): CandidatoPendencia[] {
  return [...candidatosMensais(entrada), ...candidatosDeGozo(entrada)];
}

function candidatosMensais(entrada: EntradaObrigacoes): CandidatoPendencia[] {
  const vencimentos = vencimentosMensais(
    entrada.obrigacoes,
    referenciasDaJanela(entrada.hoje),
    entrada.diasNaoUteis,
  ).filter((v) => dentroDaJanela(v.venceEm, entrada.hoje));
  return entrada.empresaIds.flatMap((empresaClienteId) =>
    vencimentos
      .filter(
        (v) =>
          !(
            CODIGOS_BLOQUEADOS_PELO_FECHAMENTO.includes(v.codigo) &&
            competenciaFechada(
              entrada.competenciasFechadas,
              empresaClienteId,
              v.referencia,
            )
          ),
      )
      .map((v) => ({
        chave: `OBRIG:${empresaClienteId}:${v.codigo}:${rotuloDaReferencia(v.referencia)}`,
        empresaClienteId,
        titulo: tituloDaPendencia(
          `${v.rotulo} vence em ${formatarDataBr(v.venceEm)}`,
        ),
        venceEm: v.venceEm,
      })),
  );
}

function candidatosDeGozo(entrada: EntradaObrigacoes): CandidatoPendencia[] {
  const regrasDeGozo = entrada.obrigacoes.filter(
    (o) => o.regra.tipo === 'DIAS_ANTES_DO_GOZO',
  );
  return entrada.gozos.flatMap((gozo) =>
    regrasDeGozo.flatMap((obrigacao): CandidatoPendencia[] => {
      const venceEm = vencimentoDaObrigacao(
        obrigacao.regra,
        { gozoInicio: gozo.inicio },
        entrada.diasNaoUteis,
      );
      if (!dentroDaJanela(venceEm, entrada.hoje)) return [];
      return [
        {
          chave: `OBRIG:${gozo.empresaClienteId}:${obrigacao.codigo}:${gozo.ausenciaId}`,
          empresaClienteId: gozo.empresaClienteId,
          vinculoId: gozo.vinculoId,
          titulo: tituloDaPendencia(
            `${obrigacao.rotulo} vence em ${formatarDataBr(venceEm)}`,
          ),
          venceEm,
        },
      ];
    }),
  );
}

async function lerGozos(
  tx: Prisma.TransactionClient,
  escritorioId: string,
  hoje: string,
  obrigacoes: readonly Obrigacao[],
): Promise<{ itens: GozoPrevisto[]; truncado: boolean }> {
  const dias = obrigacoes.flatMap((o) =>
    o.regra.tipo === 'DIAS_ANTES_DO_GOZO' ? [o.regra.dias] : [],
  );
  if (dias.length === 0) return { itens: [], truncado: false };
  const linhas = await tx.ausencia.findMany({
    where: {
      escritorioId,
      tipo: 'FERIAS',
      situacao: 'PREVISTA',
      inicio: {
        gte: diaParaData(somarDias(hoje, Math.min(...dias))),
        lte: diaParaData(
          somarDias(hoje, Math.max(...dias) + JANELA_DIAS + MARGEM_GOZO_DIAS),
        ),
      },
      vinculo: { dataDesligamento: null },
    },
    select: {
      id: true,
      vinculoId: true,
      inicio: true,
      vinculo: { select: { empresaClienteId: true } },
    },
    orderBy: [{ inicio: 'asc' }, { id: 'asc' }],
    take: LIMITE_GOZOS + 1,
  });
  return {
    truncado: linhas.length > LIMITE_GOZOS,
    itens: linhas.slice(0, LIMITE_GOZOS).map((l) => ({
      ausenciaId: l.id,
      vinculoId: l.vinculoId,
      empresaClienteId: l.vinculo.empresaClienteId,
      inicio: diaCivil(l.inicio),
    })),
  };
}

function competenciaFechada(
  fechadas: readonly EmpresaCompetencia[],
  empresaClienteId: string,
  ref: ReferenciaMensal,
): boolean {
  return fechadas.some(
    (f) =>
      f.empresaClienteId === empresaClienteId &&
      f.ano === ref.ano &&
      f.mes === ref.mes,
  );
}

function rotuloDaReferencia(ref: ReferenciaMensal): string {
  return `${ref.ano}-${String(ref.mes).padStart(2, '0')}`;
}

// AAAA-MM-DD para DD/MM/AAAA, sem passar por Date (sem efeito de fuso).
function formatarDataBr(dia: string): string {
  const [ano, mes, diaDoMes] = dia.split('-');
  return `${diaDoMes}/${mes}/${ano}`;
}
