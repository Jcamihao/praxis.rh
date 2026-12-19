-- Merge dos CHECKs de origem da PendenciaRegra (conectores itens 4, 10 e 11). Cada item refez o CHECK
-- so com as origens da sua branch (o ultimo a rodar apagaria as outras). Esta migration roda depois de
-- todas e fixa a lista completa: 9 antigas + FOLHA_TETO_HE (item 4) + FOLHA_ATRASADA (item 10) +
-- OBRIGACAO_VENCENDO (item 11). Origem nova depois desta exige migration que repita a lista inteira.

ALTER TABLE "PendenciaRegra" DROP CONSTRAINT "PendenciaRegra_origem_check";

ALTER TABLE "PendenciaRegra" ADD CONSTRAINT "PendenciaRegra_origem_check"
  CHECK ("origem" IN ('DOCUMENTO_VENCENDO', 'ATESTADO_SOMA', 'AFASTAMENTO_PRAZO', 'CHECKLIST_PASSO_VENCIDO', 'ASO_VENCENDO', 'ASO_RETORNO', 'CAT_PRAZO', 'AUSENCIA_EM_FERIAS', 'FOLHA_MESTRE_INCOMPLETO', 'FOLHA_TETO_HE', 'FOLHA_ATRASADA', 'OBRIGACAO_VENCENDO'));
