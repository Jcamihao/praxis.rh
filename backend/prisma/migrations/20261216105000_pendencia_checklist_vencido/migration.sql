-- Pendencia de checklist (plano DP fase 1, task 7): a origem CHECKLIST_PASSO_VENCIDO entra no
-- CHECK fechado de origem da tabela do motor 18. Uma origem nova so existe porque o CHECK e o
-- catalogo de tipos dizem que ela pode; o motor nao muda.
-- (Drop+add e o unico jeito de ampliar CHECK de lista no Postgres; nomes explicitos mantem a
-- migration reversivel.)

ALTER TABLE "PendenciaRegra" DROP CONSTRAINT "PendenciaRegra_origem_check";

ALTER TABLE "PendenciaRegra" ADD CONSTRAINT "PendenciaRegra_origem_check"
  CHECK ("origem" IN ('DOCUMENTO_VENCENDO', 'ATESTADO_SOMA', 'AFASTAMENTO_PRAZO', 'CHECKLIST_PASSO_VENCIDO'));
