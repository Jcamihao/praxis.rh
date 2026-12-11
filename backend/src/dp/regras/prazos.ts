import { numeroDoDia, somarDias } from '../../comum/datas';

// Motor puro do bloco D da spec DP: o prazo corre da LINHA da TabelaPrazoAfastamento (dado
// seedado em migration), nunca de IF de prazo no codigo. A selecao escolhe O codigo aplicavel
// pela situacao do afastamento; o calculo (calc) da linha decide a data sobre a data do evento.
// Nada aqui toca banco: tabela e rel6gio entram injetados (golden do MOS no spec).

export const ESPECIES_AFASTAMENTO = [
  'AUXILIO_DOENCA',
  'ACIDENTE_TRABALHO',
  'MATERNIDADE',
  'OUTRA',
] as const;
export type EspecieAfastamento = (typeof ESPECIES_AFASTAMENTO)[number];

export const CODIGOS_PRAZO = [
  'CONCESSAO_MAIOR_15',
  'CONCESSAO_ATE_15',
  'SOMATORIO_60',
  'NOVA_DOENCA_NO_PRAZO',
  'FIM_AFASTAMENTO',
] as const;
export type CodigoPrazo = (typeof CODIGOS_PRAZO)[number];

export const CALCS_PRAZO = [
  'DIA_16_DA_OCORRENCIA',
  'DIA_15_MES_SEGUINTE',
  'PRIMEIRO_DIA_DO_EVENTO',
] as const;
export type CalcPrazo = (typeof CALCS_PRAZO)[number];

export type LinhaPrazo = {
  codigo: CodigoPrazo;
  descricao: string;
  calc: CalcPrazo;
  janelaDias: number | null;
};

// Estado do afastamento ja derivado pelo chamador: `diasAcumulados` soma o periodo (com
// prorrogoes) e `novaDoencaAposRetorno` so vem preenchida quando a nova doenca foi informada.
export type EstadoAfastamento = {
  especie: EspecieAfastamento;
  inicio: string;
  fim: string | null;
  diasAcumulados: number;
  novaDoencaAposRetorno: string | null;
  retornoEm: string | null;
};

export type PrazoVigente = {
  codigo: CodigoPrazo;
  descricao: string;
  venceEm: string;
};

const JANELA_PADRAO_NOVA_DOENCA = 60;
const SOMATORIO_PADRAO = 60;

function diaParaIso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function isoParaDia(iso: string): Date {
  return new Date(`${iso}T00:00:00Z`);
}

function diasEntre(inicio: string, fim: string): number {
  return numeroDoDia(fim) - numeroDoDia(inicio);
}

function dia15MesSeguinte(iso: string): string {
  const d = isoParaDia(iso);
  const mesSeguinte = new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 15),
  );
  return diaParaIso(mesSeguinte);
}

function vence(linha: LinhaPrazo, evento: string): string {
  switch (linha.calc) {
    case 'PRIMEIRO_DIA_DO_EVENTO':
      return evento;
    case 'DIA_16_DA_OCORRENCIA':
      return somarDias(evento, 15);
    case 'DIA_15_MES_SEGUINTE':
      return dia15MesSeguinte(evento);
  }
}

function selecionar(
  af: EstadoAfastamento,
  tabela: LinhaPrazo[],
): { codigo: CodigoPrazo; evento: string } | null {
  if (af.fim === null) {
    return af.diasAcumulados > 15
      ? { codigo: 'CONCESSAO_MAIOR_15', evento: af.inicio }
      : { codigo: 'CONCESSAO_ATE_15', evento: af.inicio };
  }
  const retorno = af.retornoEm ?? af.fim;
  const janelaNovaDoenca =
    tabela.find((l) => l.codigo === 'NOVA_DOENCA_NO_PRAZO')?.janelaDias ??
    JANELA_PADRAO_NOVA_DOENCA;
  if (
    af.novaDoencaAposRetorno !== null &&
    af.retornoEm !== null &&
    diasEntre(af.retornoEm, af.novaDoencaAposRetorno) <= janelaNovaDoenca
  ) {
    return { codigo: 'NOVA_DOENCA_NO_PRAZO', evento: af.novaDoencaAposRetorno };
  }
  const somatorio =
    tabela.find((l) => l.codigo === 'SOMATORIO_60')?.janelaDias ??
    SOMATORIO_PADRAO;
  if (af.diasAcumulados >= somatorio) {
    return { codigo: 'SOMATORIO_60', evento: retorno };
  }
  return { codigo: 'FIM_AFASTAMENTO', evento: retorno };
}

// A selecao e o calculo do prazo nao dependem do dia de hoje: o vencimento e sempre absoluto a
// partir do evento. Quem compara com a data corrente (janelas de pendencia) e o chamador.
export function prazoCorrente(
  af: EstadoAfastamento,
  tabela: LinhaPrazo[],
): PrazoVigente | null {
  const escolha = selecionar(af, tabela);
  if (escolha === null) return null;
  const linha = tabela.find((l) => l.codigo === escolha.codigo);
  if (linha === undefined) return null;
  return {
    codigo: linha.codigo,
    descricao: linha.descricao,
    venceEm: vence(linha, escolha.evento),
  };
}
