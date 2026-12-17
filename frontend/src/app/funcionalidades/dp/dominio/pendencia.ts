export const ORIGENS_PENDENCIA = [
  'DOCUMENTO_VENCENDO',
  'ATESTADO_SOMA',
  'AFASTAMENTO_PRAZO',
  'CHECKLIST_PASSO_VENCIDO',
  'ASO_VENCENDO',
  'ASO_RETORNO',
  'CAT_PRAZO',
  'AUSENCIA_EM_FERIAS',
  'FOLHA_MESTRE_INCOMPLETO',
  'FOLHA_ATRASADA',
  'OBRIGACAO_VENCENDO',
  'FOLHA_TETO_HE',
] as const;
export type OrigemPendencia = (typeof ORIGENS_PENDENCIA)[number];

export const ESTADOS_PENDENCIA = [
  'SUGERIDA',
  'ACEITA',
  'DISPENSADA',
  'RESOLVIDA',
] as const;
export type EstadoPendencia = (typeof ESTADOS_PENDENCIA)[number];

/** Lembrete sugerido pelo motor de pendências. Vem de GET /lembretes/sugeridos. */
/** Resposta de GET /lembretes/sugeridos: `{ itens, total, ilegiveis }`; `ilegiveis` conta linhas com título ilegível que saem da lista. */
export type ListaSugerida = {
  itens: PendenciaDto[];
  ilegiveis: number;
};

export type PendenciaDto = {
  id: string;
  origem: OrigemPendencia;
  titulo: string;
  venceEm: string;
  estado: EstadoPendencia;
  empresaClienteId: string | null;
  pessoaId: string | null;
  vinculoId: string | null;
  lembreteId: string | null;
  decididoEm: string | null;
  resolvidoEm: string | null;
};

export type ReciboAceitePendencia = {
  pendenciaId: string;
  estado: 'ACEITA';
  lembrete: { id: string; titulo: string; venceEm: string };
};

export type ReciboDispensaPendencia = {
  pendenciaId: string;
  estado: 'DISPENSADA';
  decididoEm: string;
};

export const ROTULOS_ORIGEM: Record<OrigemPendencia, string> = {
  DOCUMENTO_VENCENDO: 'Documento vencendo',
  ATESTADO_SOMA: 'Atestados somam mais de 15 dias em 60',
  AFASTAMENTO_PRAZO: 'Prazo de afastamento perto',
  CHECKLIST_PASSO_VENCIDO: 'Passo do checklist vencido',
  ASO_VENCENDO: 'ASO vencendo',
  ASO_RETORNO: 'ASO de retorno pendente',
  CAT_PRAZO: 'Prazo da CAT perto',
  AUSENCIA_EM_FERIAS: 'Ausência dentro de férias',
  FOLHA_MESTRE_INCOMPLETO: 'Mestre de folha incompleto',
  FOLHA_ATRASADA: 'Folha atrasada',
  OBRIGACAO_VENCENDO: 'Obrigação vencendo',
  FOLHA_TETO_HE: 'Horas extras acima do teto',
};

export const ROTULOS_ESTADO_PENDENCIA: Record<EstadoPendencia, string> = {
  SUGERIDA: 'Sugerida',
  ACEITA: 'Aceita',
  DISPENSADA: 'Dispensada',
  RESOLVIDA: 'Resolvida',
};
