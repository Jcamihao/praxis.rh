export const GRAUS_RISCO = ['GRAU_1', 'GRAU_2', 'GRAU_3', 'GRAU_4'] as const;
export type GrauRisco = (typeof GRAUS_RISCO)[number];

/** PGR como o DP o devolve. Agentes são dado de saúde. */
export type PgrDto = {
  id: string;
  empresaClienteId: string;
  cargo: string | null;
  risco: GrauRisco;
  agentes: string;
  atualizadoEm: string;
};

export type ListaPgr = {
  itens: PgrDto[];
  ilegiveis: number;
};

export type NovoPgr = {
  empresaClienteId: string;
  cargo?: string;
  risco: GrauRisco;
  agentes: string;
};

export type AtualizacaoPgr = {
  risco?: GrauRisco;
  agentes?: string;
};

export const ROTULOS_GRAU_RISCO: Record<GrauRisco, string> = {
  GRAU_1: 'Grau 1',
  GRAU_2: 'Grau 2',
  GRAU_3: 'Grau 3',
  GRAU_4: 'Grau 4',
};

/** Sem cargo o PGR vale para todos os cargos da empresa. */
export function rotuloCargoPgr(cargo: string | null): string {
  return cargo ?? 'Todos os cargos';
}
