-- Pendencias de saude ocupacional (plano fase 2, task 10): ASO_VENCENDO, ASO_RETORNO,
-- CAT_PRAZO e AUSENCIA_EM_FERIAS entram no CHECK fechado de origem do motor 18. O motor
-- nao muda: origem nova so existe porque o CHECK e as fontes dizem que ela pode.

ALTER TABLE "PendenciaRegra" DROP CONSTRAINT "PendenciaRegra_origem_check";

ALTER TABLE "PendenciaRegra" ADD CONSTRAINT "PendenciaRegra_origem_check"
  CHECK ("origem" IN ('DOCUMENTO_VENCENDO', 'ATESTADO_SOMA', 'AFASTAMENTO_PRAZO', 'CHECKLIST_PASSO_VENCIDO', 'ASO_VENCENDO', 'ASO_RETORNO', 'CAT_PRAZO', 'AUSENCIA_EM_FERIAS'));
