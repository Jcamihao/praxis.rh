-- DP fase 3 (bloco G): indicador mensal por empresa -- retrato da conferencia gravado no
-- POST de registro (sobrescreve a mesma competencia: a fotografia corrente do mes). Nao e
-- livro-razao: e serie historica de conferencia, sem dado sensivel (so contagens e codigos).
-- Os CHECKs de mes/ano dao dente ao formato da competencia; RLS e grants no padrao do modulo.

CREATE TABLE "IndicadorMes" (
    "empresaClienteId" TEXT NOT NULL,
    "escritorioId" TEXT NOT NULL,
    "ano" INTEGER NOT NULL,
    "mes" INTEGER NOT NULL,
    "fechadaNoPrazo" BOOLEAN NOT NULL,
    "reprocessadas" INTEGER NOT NULL,
    "eventosForaPrazo" INTEGER NOT NULL,
    "pendenciasAbertas" INTEGER NOT NULL,
    "bloqueios" INTEGER NOT NULL,
    "avisos" INTEGER NOT NULL,
    "itens" JSONB,
    "registradoPorId" TEXT NOT NULL,
    "registradoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "IndicadorMes_pkey" PRIMARY KEY ("empresaClienteId","escritorioId","ano","mes"),
    CONSTRAINT "IndicadorMes_ano_check" CHECK ("ano" BETWEEN 2000 AND 2100),
    CONSTRAINT "IndicadorMes_mes_check" CHECK ("mes" BETWEEN 1 AND 12),
    CONSTRAINT "IndicadorMes_contagens_check" CHECK (
      "reprocessadas" >= 0 AND "eventosForaPrazo" >= 0 AND "pendenciasAbertas" >= 0
      AND "bloqueios" >= 0 AND "avisos" >= 0
    )
);

CREATE INDEX "IndicadorMes_escritorioId_ano_mes_idx" ON "IndicadorMes"("escritorioId","ano","mes");

ALTER TABLE "IndicadorMes" ADD CONSTRAINT "IndicadorMes_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "IndicadorMes" ADD CONSTRAINT "IndicadorMes_empresaClienteId_escritorioId_fkey" FOREIGN KEY ("empresaClienteId","escritorioId") REFERENCES "EmpresaCliente"("id","escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "IndicadorMes" ADD CONSTRAINT "IndicadorMes_registradoPorId_escritorioId_fkey" FOREIGN KEY ("registradoPorId","escritorioId") REFERENCES "Usuario"("id","escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;

REVOKE ALL ON "IndicadorMes" FROM praxis_rh_app;
GRANT SELECT, INSERT ON "IndicadorMes" TO praxis_rh_app;
-- ReRegistrar sobrescreve a fotografia: so as colunas do retrato (chave e imutavel).
GRANT UPDATE ("fechadaNoPrazo","reprocessadas","eventosForaPrazo","pendenciasAbertas","bloqueios","avisos","itens","registradoPorId","registradoEm") ON "IndicadorMes" TO praxis_rh_app;

ALTER TABLE "IndicadorMes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "IndicadorMes" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "IndicadorMes" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));
