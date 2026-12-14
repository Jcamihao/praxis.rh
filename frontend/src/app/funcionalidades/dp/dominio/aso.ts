export const TIPOS_ASO = [
  'ADMISSIONAL',
  'PERIODICO',
  'RETORNO',
  'MUDANCA_RISCO',
  'DEMISSIONAL',
] as const;
export type TipoAso = (typeof TIPOS_ASO)[number];

export const RESULTADOS_ASO = ['APTO', 'INAPTO'] as const;
export type ResultadoAso = (typeof RESULTADOS_ASO)[number];

export const JANELAS_ASO = ['30', '15', '7'] as const;
export type JanelaAso = (typeof JANELAS_ASO)[number];

export const CAUSAS_ADIAMENTO = ['FERIAS', 'AFASTAMENTO'] as const;
export type CausaAdiamento = (typeof CAUSAS_ADIAMENTO)[number];

/** ASO como o DP o devolve. Resultado, emissor e observação são dado de saúde. */
export type AsoDto = {
  id: string;
  vinculoId: string;
  tipo: TipoAso;
  realizadaEm: string;
  resultado: ResultadoAso;
  emissor: string;
  observacao: string | null;
  arquivoId: string | null;
  corrigida: boolean;
  corrigindoId: string | null;
};

export type DerivacaoAso = {
  venceEm: string | null;
  adiadoPara: string | null;
  causaAdiamento: CausaAdiamento | null;
};

export type AsoListaItem = AsoDto & { derive: DerivacaoAso };

export type ListaAsos = {
  itens: AsoListaItem[];
  ilegiveis: number;
};

export type FiltroAsos = {
  vinculoId?: string;
  tipo?: TipoAso;
  janela?: JanelaAso;
};

export type NovoAso = {
  vinculoId: string;
  tipo: TipoAso;
  realizadaEm: string;
  resultado: ResultadoAso;
  emissor: string;
  observacao?: string;
  corrigindoId?: string;
};

export const ROTULOS_TIPO_ASO: Record<TipoAso, string> = {
  ADMISSIONAL: 'Admissional',
  PERIODICO: 'Periódico',
  RETORNO: 'Retorno ao trabalho',
  MUDANCA_RISCO: 'Mudança de risco',
  DEMISSIONAL: 'Demissional',
};

export const ROTULOS_RESULTADO_ASO: Record<ResultadoAso, string> = {
  APTO: 'Apto',
  INAPTO: 'Inapto',
};

export const ROTULOS_CAUSA_ADIAMENTO: Record<CausaAdiamento, string> = {
  FERIAS: 'Férias',
  AFASTAMENTO: 'Afastamento',
};
