export const GRAUS_RISCO = ['GRAU_1', 'GRAU_2', 'GRAU_3', 'GRAU_4'] as const;
export type GrauRisco = (typeof GRAUS_RISCO)[number];

import { dataHoraDaAssinatura } from './estado-bloco-assinatura';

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

/** PGRs de todas as empresas (o servidor só lista por empresa). */
export type PgrDasEmpresas = {
  itens: PgrDto[];
  ilegiveis: number;
  nomeDaEmpresa: Map<string, string>;
  /** Empresas cuja lista de PGR não carregou. */
  empresasComFalha: number;
};

export type PgrComEmpresa = { pgr: PgrDto; empresa: string };

/** Dia da última atualização (instante UTC do servidor mostrado no relógio local). */
export function dataDeAtualizacaoPgr(atualizadoEm: string): string {
  return dataHoraDaAssinatura(atualizadoEm).slice(0, 10);
}

/** Sem cargo o PGR vale para todos os cargos da empresa. */
export function rotuloCargoPgr(cargo: string | null): string {
  return cargo ?? 'Todos os cargos';
}
