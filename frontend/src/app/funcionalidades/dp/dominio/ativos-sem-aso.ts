export const MOTIVOS_SEM_ASO = [
  'SEM_ASO',
  'ASO_VENCIDO',
  'RETORNO_PENDENTE',
] as const;
export type MotivoSemAso = (typeof MOTIVOS_SEM_ASO)[number];

export type AtivoSemAso = {
  vinculoId: string;
  motivo: MotivoSemAso;
};

export type ListaAtivosSemAso = {
  itens: AtivoSemAso[];
  total: number;
};

export const ROTULOS_MOTIVO_SEM_ASO: Record<MotivoSemAso, string> = {
  SEM_ASO: 'Sem ASO',
  ASO_VENCIDO: 'ASO vencido',
  RETORNO_PENDENTE: 'Retorno pendente',
};
