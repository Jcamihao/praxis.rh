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

export const CALCULOS_PRAZO = [
  'DIA_16_DA_OCORRENCIA',
  'DIA_15_MES_SEGUINTE',
  'PRIMEIRO_DIA_DO_EVENTO',
] as const;
export type CalculoPrazo = (typeof CALCULOS_PRAZO)[number];

export type PrazoVigente = {
  codigo: CodigoPrazo;
  descricao: string;
  venceEm: string;
};

/** Afastamento como o DP o devolve. A espécie é dado de saúde. */
export type AfastamentoDto = {
  id: string;
  empresaClienteId: string;
  vinculoId: string;
  ausenciaOrigemId: string | null;
  especie: EspecieAfastamento;
  inicio: string;
  fim: string | null;
  observacao: string | null;
  criadoEm: string;
  prazo: PrazoVigente | null;
  alertaCat: boolean;
};

export type ListaAfastamentos = {
  itens: AfastamentoDto[];
  ilegiveis: number;
};

export type EstadoAfastamentoFiltro = 'aberto' | 'fechado';

export type FiltroAfastamentos = {
  vinculoId?: string;
  estado?: EstadoAfastamentoFiltro;
};

export type NovoAfastamento = {
  vinculoId: string;
  especie: EspecieAfastamento;
  inicio: string;
  fim?: string;
  observacao?: string;
  ausenciaOrigemId?: string;
};

export type Prorrogacao = {
  inicio: string;
  fim: string;
};

export const ROTULOS_ESPECIE: Record<EspecieAfastamento, string> = {
  AUXILIO_DOENCA: 'Auxílio-doença',
  ACIDENTE_TRABALHO: 'Acidente de trabalho',
  MATERNIDADE: 'Maternidade',
  OUTRA: 'Outra',
};

export const ROTULOS_PRAZO: Record<CodigoPrazo, string> = {
  CONCESSAO_MAIOR_15: 'Concessão acima de 15 dias',
  CONCESSAO_ATE_15: 'Concessão até 15 dias',
  SOMATORIO_60: 'Soma de 60 dias',
  NOVA_DOENCA_NO_PRAZO: 'Nova doença dentro do prazo',
  FIM_AFASTAMENTO: 'Fim do afastamento',
};

export const ROTULOS_CALCULO_PRAZO: Record<CalculoPrazo, string> = {
  DIA_16_DA_OCORRENCIA: 'Dia 16 da ocorrência',
  DIA_15_MES_SEGUINTE: 'Dia 15 do mês seguinte',
  PRIMEIRO_DIA_DO_EVENTO: 'Primeiro dia do evento',
};

/** Aberto enquanto não há fim; o pill do design diz Aberto ou Fechado. */
export function rotuloEstadoAfastamento(fim: string | null): string {
  return fim === null ? 'Aberto' : 'Fechado';
}
