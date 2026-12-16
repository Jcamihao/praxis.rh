-- Folha atrasada (conectores item 10): FOLHA_ATRASADA entra no CHECK fechado de origem do motor
-- de pendencias. O motor nao muda: origem nova so existe porque o CHECK e a fonte dizem que ela pode.

ALTER TABLE "PendenciaRegra" DROP CONSTRAINT "PendenciaRegra_origem_check";

ALTER TABLE "PendenciaRegra" ADD CONSTRAINT "PendenciaRegra_origem_check"
  CHECK ("origem" IN ('DOCUMENTO_VENCENDO', 'ATESTADO_SOMA', 'AFASTAMENTO_PRAZO', 'CHECKLIST_PASSO_VENCIDO', 'ASO_VENCENDO', 'ASO_RETORNO', 'CAT_PRAZO', 'AUSENCIA_EM_FERIAS', 'FOLHA_MESTRE_INCOMPLETO', 'FOLHA_ATRASADA'));
