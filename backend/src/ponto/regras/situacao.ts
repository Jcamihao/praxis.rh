import {
  cobertoPorAusencia,
  ContextoDias,
  ehDiaDeTrabalho,
} from './calendario';
import { Jornada } from './jornada';

export type SituacaoDia =
  'PRESENTE' | 'ATRASADO' | 'EM_FERIAS' | 'AUSENTE' | 'NAO_UTIL';

// Situacao de um dia no painel. Ferias so conta quando o modulo FERIAS esta ligado (quem monta o contexto decide).
export function situacaoDoDia(
  entrada: number | null,
  atraso: number,
  dia: string,
  jornada: Jornada,
  ctx: ContextoDias,
): SituacaoDia {
  if (entrada !== null) return atraso > 0 ? 'ATRASADO' : 'PRESENTE';
  if (cobertoPorAusencia(dia, ctx.ausencias, ['FERIAS'])) return 'EM_FERIAS';
  return ehDiaDeTrabalho(dia, jornada, ctx) ? 'AUSENTE' : 'NAO_UTIL';
}
