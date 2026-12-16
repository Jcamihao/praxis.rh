import { arredondarFracao } from './valores';

const BPS = 10_000n;
export const CODIGOS_HORA_EXTRA = ['HE50', 'HE100', 'DSR_HE'];

export type SnapshotIndicadores = {
  faltasInjustificadas: number;
  diasUteisMes: number;
};

// Snapshot gravado em ConsolidacaoVinculo.dados (Json): so entra no indicador o que for inteiro nao negativo.
export function lerIndicadoresDoSnapshot(
  dados: unknown,
): SnapshotIndicadores | null {
  if (typeof dados !== 'object' || dados === null) return null;
  const { faltasInjustificadas, diasUteisMes } = dados as Record<
    string,
    unknown
  >;
  if (
    !ehInteiroNaoNegativo(faltasInjustificadas) ||
    !ehInteiroNaoNegativo(diasUteisMes)
  ) {
    return null;
  }
  return { faltasInjustificadas, diasUteisMes };
}

function ehInteiroNaoNegativo(valor: unknown): valor is number {
  return Number.isSafeInteger(valor) && (valor as number) >= 0;
}

// Soma das verbas de hora extra do mes (HE50, HE100 e DSR_HE), em centavos.
export function heDoMesCentavos(
  verbas: { codigo: string; valor: number }[],
): number {
  return verbas
    .filter(({ codigo }) => CODIGOS_HORA_EXTRA.includes(codigo))
    .reduce((soma, { valor }) => soma + valor, 0);
}

// Faltas sobre o total de dias uteis dos vinculos (soma por consolidacao), em bps. Zero dias: null.
export function absenteismoBps(
  faltas: number,
  diasUteis: number,
): number | null {
  if (diasUteis === 0) return null;
  return arredondarFracao(BigInt(faltas) * BPS, BigInt(diasUteis));
}

// Desligados no periodo sobre a media de ativos (inicio e fim do periodo), em bps.
export function rotatividade12mBps(
  desligados: number,
  ativosInicio: number,
  ativosFim: number,
): number | null {
  const somaAtivos = BigInt(ativosInicio) + BigInt(ativosFim);
  if (somaAtivos === 0n) return null;
  return arredondarFracao(2n * BigInt(desligados) * BPS, somaAtivos);
}

// Mesmo dia civil um ano antes (AAAA-MM-DD). Em 29/fev sem bissexto, cai em 28/fev.
export function inicioDaJanelaDeDozeMeses(hoje: string): string {
  const [ano, mes, dia] = hoje.split('-').map(Number);
  const ultimoDiaDoMes = new Date(Date.UTC(ano - 1, mes, 0)).getUTCDate();
  const diaAjustado = Math.min(dia, ultimoDiaDoMes);
  return [ano - 1, mes, diaAjustado]
    .map((parte, indice) => String(parte).padStart(indice === 0 ? 4 : 2, '0'))
    .join('-');
}
