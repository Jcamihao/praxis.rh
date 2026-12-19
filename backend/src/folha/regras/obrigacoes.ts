import { numeroDoDia, somarDias } from '../../comum/datas';

// Calendario de obrigacoes trabalhistas como dado (tabela OBRIGACOES). Regra pura, sem banco.
// Datas civis AAAA-MM-DD. Fim de semana ou dia nao util antecipa para o dia util anterior.
export const JANELA_DIAS = 7;
// Recuo maximo ao procurar dia util: passar disso indica tabela de feriados corrompida.
export const LIMITE_RECUO_DIAS = 31;
// Referencia do mes anterior e do proprio mes: o mes seguinte nunca cai na janela de 7 dias.
const DESLOCAMENTOS_DE_REFERENCIA = [-1, 0];
// Feriado do mes anterior pode antecipar um vencimento do inicio deste mes.
const DIAS_ANTES_DO_INICIO_DO_MES = 10;

export type RegraObrigacao =
  | { tipo: 'DIA_DO_MES_SEGUINTE'; dia: number }
  | { tipo: 'DIAS_ANTES_DO_GOZO'; dias: number };

export type Obrigacao = {
  codigo: string;
  rotulo: string;
  regra: RegraObrigacao;
};

export type ReferenciaMensal = { ano: number; mes: number };
export type Referencia = ReferenciaMensal | { gozoInicio: string };

export type VencimentoMensal = {
  codigo: string;
  rotulo: string;
  referencia: ReferenciaMensal;
  venceEm: string;
};

export function vencimentoDaObrigacao(
  regra: RegraObrigacao,
  referencia: Referencia,
  diasNaoUteis: readonly string[],
): string {
  return diaUtilAnterior(dataBruta(regra, referencia), diasNaoUteis);
}

export function dentroDaJanela(venceEm: string, hoje: string): boolean {
  return venceEm >= hoje && venceEm <= somarDias(hoje, JANELA_DIAS);
}

export function referenciaDe(dia: string): ReferenciaMensal {
  return { ano: Number(dia.slice(0, 4)), mes: Number(dia.slice(5, 7)) };
}

export function mesVizinho(
  ref: ReferenciaMensal,
  deslocamento: number,
): ReferenciaMensal {
  const indice = ref.ano * 12 + (ref.mes - 1) + deslocamento;
  return { ano: Math.floor(indice / 12), mes: (indice % 12) + 1 };
}

export function referenciasDaJanela(hoje: string): ReferenciaMensal[] {
  return DESLOCAMENTOS_DE_REFERENCIA.map((d) =>
    mesVizinho(referenciaDe(hoje), d),
  );
}

export function primeiroDiaDoMes(hoje: string): string {
  return `${hoje.slice(0, 7)}-01`;
}

export function ultimoDiaDoMes(hoje: string): string {
  const proximo = mesVizinho(referenciaDe(hoje), 1);
  const primeiroDoProximo = `${proximo.ano}-${String(proximo.mes).padStart(2, '0')}-01`;
  return somarDias(primeiroDoProximo, -1);
}

// Intervalo de feriados a consultar para os vencimentos do mes de "hoje" (inclui antecipacoes do mes anterior).
export function janelaDiasNaoUteis(hoje: string): [string, string] {
  return [
    somarDias(primeiroDiaDoMes(hoje), -DIAS_ANTES_DO_INICIO_DO_MES),
    ultimoDiaDoMes(hoje),
  ];
}

// Vencimentos das obrigacoes mensais para as referencias dadas (so regra DIA_DO_MES_SEGUINTE).
export function vencimentosMensais(
  obrigacoes: readonly Obrigacao[],
  referencias: readonly ReferenciaMensal[],
  diasNaoUteis: readonly string[],
): VencimentoMensal[] {
  return obrigacoes.flatMap((obrigacao) =>
    obrigacao.regra.tipo !== 'DIA_DO_MES_SEGUINTE'
      ? []
      : referencias.map((referencia) => ({
          codigo: obrigacao.codigo,
          rotulo: obrigacao.rotulo,
          referencia,
          venceEm: vencimentoDaObrigacao(
            obrigacao.regra,
            referencia,
            diasNaoUteis,
          ),
        })),
  );
}

// Obrigacoes mensais que vencem no mes civil de "hoje" (referencia = mes anterior).
export function obrigacoesDoMes(
  obrigacoes: readonly Obrigacao[],
  hoje: string,
  diasNaoUteis: readonly string[],
): { codigo: string; rotulo: string; venceEm: string }[] {
  const mesAtual = hoje.slice(0, 7);
  return vencimentosMensais(
    obrigacoes,
    [mesVizinho(referenciaDe(hoje), -1)],
    diasNaoUteis,
  )
    .filter((v) => v.venceEm.startsWith(mesAtual))
    .map(({ codigo, rotulo, venceEm }) => ({ codigo, rotulo, venceEm }))
    .sort(
      (a, b) =>
        a.venceEm.localeCompare(b.venceEm) || a.codigo.localeCompare(b.codigo),
    );
}

function dataBruta(regra: RegraObrigacao, referencia: Referencia): string {
  if (regra.tipo === 'DIA_DO_MES_SEGUINTE') {
    if (!('mes' in referencia)) {
      throw new Error('regra mensal exige referencia mensal');
    }
    // mes e 1-based: como indice de Date.UTC, aponta para o mes seguinte.
    return new Date(Date.UTC(referencia.ano, referencia.mes, regra.dia))
      .toISOString()
      .slice(0, 10);
  }
  if (!('gozoInicio' in referencia)) {
    throw new Error('regra de gozo exige data de gozo');
  }
  return somarDias(referencia.gozoInicio, -regra.dias);
}

function diaUtilAnterior(
  data: string,
  diasNaoUteis: readonly string[],
): string {
  let atual = data;
  for (let recuo = 0; recuo < LIMITE_RECUO_DIAS; recuo++) {
    if (!ehFimDeSemana(atual) && !diasNaoUteis.includes(atual)) return atual;
    atual = somarDias(atual, -1);
  }
  throw new Error('sem dia util dentro do limite de recuo');
}

// 1970-01-01 foi quinta (dia da semana 4, com domingo = 0).
function ehFimDeSemana(data: string): boolean {
  const diaDaSemana = (((numeroDoDia(data) + 4) % 7) + 7) % 7;
  return diaDaSemana === 0 || diaDaSemana === 6;
}
