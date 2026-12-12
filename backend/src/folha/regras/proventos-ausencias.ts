import { diaCivil, numeroDoDia } from '../../comum/datas';
import { diasDoIntervalo } from '../../ponto/regras/dias';
import { cindirMes, parteDoDia, type ParteDoDia } from './afastamentos';
import { verbasFerias, type ResultadoFerias } from './ferias-calc';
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

export const DIAS_PAGOS_NO_MES = 30;
const AVISO_SEM_REMUNERACAO = 'afastamento sem remuneracao da empresa no mes';
const AVISO_COMPENSAVEL = 'salario-maternidade compensavel no recolhimento';
const AVISO_FALTA_DESCARTADA = 'falta descartada por ferias ou afastamento';
const AVISO_TETO_DO_MES = 'dias pagos limitados a 30 no mes';

function estaEmFerias(dia: string, ausencias: AusenciasDoMes): boolean {
  return (ausencias.ferias?.periodos ?? []).some(({ inicio, fim }) =>
    contemDia(inicio, fim, dia),
  );
}

function coberto(dia: string, ausencias: AusenciasDoMes): boolean {
  return (
    parteDoDia(dia, ausencias.afastamentos) !== null ||
    estaEmFerias(dia, ausencias)
  );
}

// Dias uteis sem salario-base: cobertos por ferias ou por afastamento (cada um tem verba propria ou nenhuma).
export function diasSemSalarioBase(
  diasUteis: readonly string[],
  ausencias: AusenciasDoMes,
): string[] {
  return diasUteis.filter((dia) => coberto(dia, ausencias));
}

// Dias corridos do periodo cobertos por ferias ou afastamento (um dia so, mesmo que haja dois).
export function diasCorridosCobertos(
  periodo: PeriodoCompetencia,
  ausencias: AusenciasDoMes,
): number {
  return diasDoIntervalo(periodo.de, periodo.ate).filter((dia) =>
    coberto(dia, ausencias),
  ).length;
}

function ultimoDiaDoMes(de: string): string {
  const [ano, mes] = de.split('-').map(Number);
  return diaCivil(new Date(Date.UTC(ano, mes, 0)));
}

// Mes de 30 dias para o calculo: mes inteiro vale 30 (fevereiro inclusive); periodo parcial, no maximo 30.
export function diasDoMesComercial(periodo: PeriodoCompetencia): number {
  if (
    periodo.de.endsWith('-01') &&
    periodo.ate === ultimoDiaDoMes(periodo.de)
  ) {
    return DIAS_PAGOS_NO_MES;
  }
  const corridos = numeroDoDia(periodo.ate) - numeroDoDia(periodo.de) + 1;
  return Math.min(DIAS_PAGOS_NO_MES, corridos);
}

// Salario-base com ferias ou afastamento no mes: salario / 30 x dias corridos sem essas ausencias.
export function salarioBaseCorrido(
  salario: Centavos,
  periodo: PeriodoCompetencia,
  diasCobertos: number,
): Centavos {
  const dias = Math.max(0, diasDoMesComercial(periodo) - diasCobertos);
  return arredondarFracao(BigInt(salario) * BigInt(dias), 30n);
}

// Teto de 30 dias pagos por mes: maternidade primeiro, depois afastamento da empresa.
function diasPagosPorAfastamento(partes: Record<ParteDoDia, number>) {
  const maternidade = Math.min(partes.MATERNIDADE, DIAS_PAGOS_NO_MES);
  const empresa = Math.min(partes.EMPRESA, DIAS_PAGOS_NO_MES - maternidade);
  return {
    maternidade,
    empresa,
    limitou: maternidade < partes.MATERNIDADE || empresa < partes.EMPRESA,
  };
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
  const gozo = dias.filter(
    (dia) =>
      parteDoDia(dia, ausencias.afastamentos) === null &&
      estaEmFerias(dia, ausencias),
  ).length;
  const partes = cindirMes(dias, ausencias.afastamentos);
  const { maternidade, empresa, limitou } = diasPagosPorAfastamento(partes);
  const abono = ausencias.ferias?.abonoDias ?? 0;
  const avisos = [
    ...avisosDeAfastamento(partes),
    ...(limitou ? [AVISO_TETO_DO_MES] : []),
  ];
  if (!gozo && !abono && !empresa && !maternidade) {
    return { verbas: [], avisos };
  }
  const salario = salarioDasHoras(e.salarioVigente, e.periodo);
  const feriasCalc: ResultadoFerias = ausencias.ferias
    ? verbasFerias({
        salario,
        diasGozo: gozo,
        abonoDias: abono,
        faltas: ausencias.ferias.ausenciasPeriodoAquisitivo,
        limiteDias: DIAS_PAGOS_NO_MES - maternidade - empresa,
      })
    : { verbas: [], avisos: [] };
  return {
    verbas: [
      ...feriasCalc.verbas,
      ...verbaPorDias('AFASTAMENTO_EMPRESA', salario, empresa),
      ...verbaPorDias('SALARIO_MATERNIDADE', salario, maternidade),
    ],
    avisos: [...avisos, ...feriasCalc.avisos],
  };
}

function avisosDeAfastamento(partes: Record<ParteDoDia, number>): string[] {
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
