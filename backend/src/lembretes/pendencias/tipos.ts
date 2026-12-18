import type { Modulo } from '../../modulos/modulos.service';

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
  'DESLIGAMENTO_PRAZO',
] as const;
export type OrigemPendencia = (typeof ORIGENS_PENDENCIA)[number];

export const ESTADOS_PENDENCIA = [
  'SUGERIDA',
  'ACEITA',
  'DISPENSADA',
  'RESOLVIDA',
] as const;
export type EstadoPendencia = (typeof ESTADOS_PENDENCIA)[number];

// O que a fonte acha agora. A chave natural (com a origem) identifica a pendencia: mesma chave = mesma pendencia.
export type CandidatoPendencia = {
  chave: string;
  empresaClienteId?: string;
  pessoaId?: string;
  vinculoId?: string;
  titulo: string;
  venceEm: string;
};

// completa = false (ex.: teto de listagem atingido) impede resolver as pendencias da origem:
// o que nao veio na coleta nao pode ser dado como resolvido.
export type ColetaPendencia = {
  candidatos: CandidatoPendencia[];
  completa: boolean;
};

// Uma origem nova = uma classe nova que implementa esta interface, registrada no modulo. O motor nao muda.
export interface FontePendencia {
  readonly origem: OrigemPendencia;
  // Modulo dono do dado: usuario sem este modulo efetivo nao ve nem decide a pendencia.
  readonly modulo: Modulo;
  coletar(escritorioId: string): Promise<ColetaPendencia>;
}
