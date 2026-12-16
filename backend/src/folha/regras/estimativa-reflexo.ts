import type { IntervaloDeAusencia, SnapshotConsolidado } from './entrada';
import type { LinhaCalculada } from './motor';

// Estimativa de reflexo (pura): uma ausencia hipotetica entra no snapshot consolidado antes do motor.
export type AusenciaHipotetica =
  | { tipo: 'FALTA'; dias: string[] }
  | { tipo: 'FERIAS'; periodo: IntervaloDeAusencia };

export type DeltasDeReflexo = {
  deltaDsrCentavos: number;
  deltaVtCentavos: number;
  deltaInssCentavos: number;
};

export type MesDoIntervalo = {
  ano: number;
  mes: number;
  de: string;
  ate: string;
};

const pad = (valor: number) => String(valor).padStart(2, '0');

export function aplicarAusenciaHipotetica(
  snapshot: SnapshotConsolidado,
  ausencia: AusenciaHipotetica,
  diasUteis: readonly string[],
): SnapshotConsolidado {
  if (ausencia.tipo === 'FALTA') {
    const uteis = new Set(diasUteis);
    const faltas = ausencia.dias.filter((dia) => uteis.has(dia)).length;
    return {
      ...snapshot,
      faltasInjustificadas: snapshot.faltasInjustificadas + faltas,
    };
  }
  const ferias = snapshot.ferias ?? {
    abonoDias: 0,
    ausenciasPeriodoAquisitivo: 0,
    periodos: [],
  };
  const periodos = [...ferias.periodos, ausencia.periodo].sort((a, b) =>
    a.inicio.localeCompare(b.inicio),
  );
  return { ...snapshot, ferias: { ...ferias, periodos } };
}

// Delta = (linha COM a ausencia) menos (linha SEM ela). Sinal da falta:
// - DSR e provento (DSR de HE menos DSR de falta): delta negativo = recebe menos.
// - VT e INSS sao valores da verba (descontos): delta negativo = valor menor do desconto.
// Nao muda a formula; so le o sinal.
export function diferencaDeLinhas(
  com: LinhaCalculada,
  sem: LinhaCalculada,
): DeltasDeReflexo {
  return {
    deltaDsrCentavos: dsrLiquido(com) - dsrLiquido(sem),
    deltaVtCentavos: valorDoCodigo(com, 'VT') - valorDoCodigo(sem, 'VT'),
    deltaInssCentavos: valorDoCodigo(com, 'INSS') - valorDoCodigo(sem, 'INSS'),
  };
}

// Divide o intervalo em competencias (mes civil), cada uma com o trecho que cai nela.
export function mesesDoIntervalo(
  inicio: string,
  fim: string,
): MesDoIntervalo[] {
  const meses: MesDoIntervalo[] = [];
  let ano = Number(inicio.slice(0, 4));
  let mes = Number(inicio.slice(5, 7));
  const ultimoMes = fim.slice(0, 7);
  while (`${ano}-${pad(mes)}` <= ultimoMes) {
    const ultimoDia = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
    const primeiroDiaDoMes = `${ano}-${pad(mes)}-01`;
    const ultimoDiaDoMes = `${ano}-${pad(mes)}-${pad(ultimoDia)}`;
    meses.push({
      ano,
      mes,
      de: primeiroDiaDoMes > inicio ? primeiroDiaDoMes : inicio,
      ate: ultimoDiaDoMes < fim ? ultimoDiaDoMes : fim,
    });
    mes += 1;
    if (mes > 12) {
      mes = 1;
      ano += 1;
    }
  }
  return meses;
}

const valorDoCodigo = (linha: LinhaCalculada, codigo: string): number =>
  linha.verbas
    .filter((verba) => verba.codigo === codigo)
    .reduce((total, verba) => total + verba.valor, 0);

const dsrLiquido = (linha: LinhaCalculada): number =>
  valorDoCodigo(linha, 'DSR_HE') - valorDoCodigo(linha, 'DSR_FALTA');
