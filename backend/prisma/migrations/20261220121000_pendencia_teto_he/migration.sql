-- Teto de HE estourado (FOLHA_TETO_HE) entra no CHECK fechado de origem do motor de pendencias.

ALTER TABLE "PendenciaRegra" DROP CONSTRAINT "PendenciaRegra_origem_check";

ALTER TABLE "PendenciaRegra" ADD CONSTRAINT "PendenciaRegra_origem_check"
  CHECK ("origem" IN ('DOCUMENTO_VENCENDO', 'ATESTADO_SOMA', 'AFASTAMENTO_PRAZO', 'CHECKLIST_PASSO_VENCIDO', 'ASO_VENCENDO', 'ASO_RETORNO', 'CAT_PRAZO', 'AUSENCIA_EM_FERIAS', 'FOLHA_MESTRE_INCOMPLETO', 'FOLHA_TETO_HE'));
