import type { Ausencia } from '../../ponto/regras/calendario';
import type { PeriodoCompetencia } from './entrada';

// Ausencias de origem que o Afastamento do DP substitui: o Afastamento e a fonte, a origem sai da folha.
export const TIPOS_ORIGEM_DO_DP: readonly string[] = ['LICENCA', 'ATESTADO'];

export type IntervaloDoAfastamento = { inicio: string; fim: string | null };

export type AusenciaDoDp = Ausencia & { id: string };

// Afastamento cobre a origem quando comeca antes ou no dia dela e termina depois dela. Fim nulo = em aberto.
export function afastamentoCobreOrigem(
  origem: { inicio: string; fim: string },
  afastamento: IntervaloDoAfastamento,
): boolean {
  return (
    afastamento.inicio <= origem.inicio &&
    (afastamento.fim === null || origem.fim <= afastamento.fim)
  );
}

// Afastamento do DP como ausencia de LICENCA. Fim nulo = em aberto, vale ate o fim da competencia.
export function ausenciaDoAfastamento(
  afastamento: { id: string } & IntervaloDoAfastamento,
  periodo: PeriodoCompetencia,
): AusenciaDoDp {
  return {
    id: afastamento.id,
    tipo: 'LICENCA',
    inicio: afastamento.inicio,
    fim: afastamento.fim ?? periodo.ate,
    abonoDias: null,
  };
}
