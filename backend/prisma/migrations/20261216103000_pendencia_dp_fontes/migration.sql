-- Pendencias do DP (plano fase 1, task 4): origens ATESTADO_SOMA e AFASTAMENTO_PRAZO entram no
-- CHECK fechado de origem da tabela do motor 18. O motor nao muda: origem nova so existe porque
-- o CHECK e o catalogo de tipos dizem que ela pode.
-- (Drop+add e o unico jeito de ampliar CHECK de lista no Postgres; nomes explicitos mantem a
-- migration reversivel.)

ALTER TABLE "PendenciaRegra" DROP CONSTRAINT "PendenciaRegra_origem_check";

ALTER TABLE "PendenciaRegra" ADD CONSTRAINT "PendenciaRegra_origem_check"
  CHECK ("origem" IN ('DOCUMENTO_VENCENDO', 'ATESTADO_SOMA', 'AFASTAMENTO_PRAZO'));
