import { cindirMes, parteDoDia } from './afastamentos';
import { verbasFerias } from './ferias-calc';
import {
  contemDia,
  salarioDasHoras,
  type VigenciaSalarial,
} from './vigencias-salariais';
import type { PeriodoCompetencia, SnapshotConsolidado } from './entrada';
import { arredondarFracao, type Centavos } from './valores';
import { tratamentoDe, type VerbaCalculada } from './verbas';

export type AusenciasDoMes = Pick<
  SnapshotConsolidado,
  'ferias' | 'afastamentos'
>;
export type ResultadoAusencias = { verbas: VerbaCalculada[]; avisos: string[] };

const AVISO_SEM_REMUNERACAO = 'afastamento sem remuneracao da empresa no mes';
const AVISO_COMPENSAVEL = 'salario-maternidade compensavel no recolhimento';
const AVISO_FALTA_DESCARTADA = 'falta descartada por ferias ou afastamento';

function estaEmFerias(dia: string, ausencias: AusenciasDoMes): boolean {
  return (ausencias.ferias?.periodos ?? []).some(({ inicio, fim }) =>
    contemDia(inicio, fim, dia),
  );
}

// Dias uteis sem salario-base: cobertos por ferias ou por afastamento (cada um tem verba propria ou nenhuma).
export function diasSemSalarioBase(
  diasUteis: readonly string[],
  ausencias: AusenciasDoMes,
): string[] {
  return diasUteis.filter(
    (dia) =>
      parteDoDia(dia, ausencias.afastamentos) !== null ||
      estaEmFerias(dia, ausencias),
  );
}

function diasDeFerias(
  dias: readonly string[],
  ausencias: AusenciasDoMes,
): string[] {
  return dias.filter(
    (dia) =>
      parteDoDia(dia, ausencias.afastamentos) === null &&
      estaEmFerias(dia, ausencias),
  );
}

function verbaPorDias(
  codigo: 'AFASTAMENTO_EMPRESA' | 'SALARIO_MATERNIDADE',
  salario: Centavos,
  dias: number,
): VerbaCalculada[] {
  if (dias === 0) return [];
  return [
    {
      codigo,
      evento: 'PROVENTO',
      valor: arredondarFracao(BigInt(salario) * BigInt(dias), 30n),
    },
  ];
}

// Ferias, afastamento da empresa (15 dias) e salario-maternidade do mes. Dias do periodo aplicavel ao vinculo.
export function verbasDeAusencias(e: {
  ausencias: AusenciasDoMes;
  salarioVigente: VigenciaSalarial[];
  periodo: PeriodoCompetencia;
  dias: readonly string[];
}): ResultadoAusencias {
  const { ausencias, dias } = e;
  const gozo = diasDeFerias(dias, ausencias);
  const partes = cindirMes(dias, ausencias.afastamentos);
  const abono = ausencias.ferias?.abonoDias ?? 0;
  const avisos = avisosDeAfastamento(partes);
  if (!gozo.length && !abono && !partes.EMPRESA && !partes.MATERNIDADE) {
    return { verbas: [], avisos };
  }
  const salario = salarioDasHoras(e.salarioVigente, e.periodo);
  const feriasCalc = ausencias.ferias
    ? verbasFerias({
        salario,
        diasGozo: gozo.length,
        abonoDias: abono,
        faltas: ausencias.ferias.ausenciasPeriodoAquisitivo,
      })
    : { verbas: [], avisos: [] };
  return {
    verbas: [
      ...feriasCalc.verbas,
      ...verbaPorDias('AFASTAMENTO_EMPRESA', salario, partes.EMPRESA),
      ...verbaPorDias('SALARIO_MATERNIDADE', salario, partes.MATERNIDADE),
    ],
    avisos: [...avisos, ...feriasCalc.avisos],
  };
}

function avisosDeAfastamento(partes: ReturnType<typeof cindirMes>): string[] {
  return partes.INSS + partes.SEM_REMUNERACAO > 0
    ? [AVISO_SEM_REMUNERACAO]
    : [];
}

export function avisosDeAusencias(
  faltasDescartadas: number,
  verbas: VerbaCalculada[],
): string[] {
  const avisos = faltasDescartadas > 0 ? [AVISO_FALTA_DESCARTADA] : [];
  const compensavel = verbas.some(
    ({ codigo, valor }) => valor > 0 && tratamentoDe(codigo).compensavel,
  );
  return compensavel ? [...avisos, AVISO_COMPENSAVEL] : avisos;
}
