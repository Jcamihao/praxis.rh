-- Task 13: lancamentos do 13o fora da folha do mes e calculos de rescisao gravados.
-- Ambos imutaveis: o papel app so le e insere (sem UPDATE, sem DELETE).

CREATE TABLE "EventoDecimoTerceiro" (
    "id" TEXT NOT NULL,
    "escritorioId" TEXT NOT NULL,
    "empresaClienteId" TEXT NOT NULL,
    "vinculoId" TEXT NOT NULL,
    "ano" INTEGER NOT NULL,
    "parcela" INTEGER NOT NULL,
    "avos" INTEGER NOT NULL,
    "valorBruto" INTEGER NOT NULL,
    "valorParcela" INTEGER NOT NULL,
    "inss" INTEGER NOT NULL,
    "irrf" INTEGER NOT NULL,
    "liquido" INTEGER NOT NULL,
    "criadoPorId" TEXT NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EventoDecimoTerceiro_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "EventoDecimoTerceiro_ano_check" CHECK ("ano" >= 1000 AND "ano" <= 9999),
    CONSTRAINT "EventoDecimoTerceiro_parcela_check" CHECK ("parcela" IN (1, 2)),
    CONSTRAINT "EventoDecimoTerceiro_avos_check" CHECK ("avos" >= 0 AND "avos" <= 12),
    CONSTRAINT "EventoDecimoTerceiro_valorBruto_check" CHECK ("valorBruto" >= 0 AND "valorBruto" <= 2147483647),
    CONSTRAINT "EventoDecimoTerceiro_valorParcela_check" CHECK ("valorParcela" >= 0 AND "valorParcela" <= 2147483647),
    CONSTRAINT "EventoDecimoTerceiro_inss_check" CHECK ("inss" >= 0 AND "inss" <= 2147483647),
    CONSTRAINT "EventoDecimoTerceiro_irrf_check" CHECK ("irrf" >= 0 AND "irrf" <= 2147483647)
);

CREATE TABLE "RescisaoCalculo" (
    "id" TEXT NOT NULL,
    "escritorioId" TEXT NOT NULL,
    "empresaClienteId" TEXT NOT NULL,
    "vinculoId" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "dataDesligamento" DATE NOT NULL,
    "resultado" JSONB NOT NULL,
    "criadoPorId" TEXT NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RescisaoCalculo_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "RescisaoCalculo_tipo_check" CHECK ("tipo" IN ('SEM_JUSTA_CAUSA', 'JUSTA_CAUSA', 'PEDIDO', 'ACORDO')),
    CONSTRAINT "RescisaoCalculo_resultado_check" CHECK (jsonb_typeof("resultado") = 'object')
);

CREATE UNIQUE INDEX "EventoDecimoTerceiro_escritorioId_vinculoId_ano_parcela_key" ON "EventoDecimoTerceiro"("escritorioId", "vinculoId", "ano", "parcela");
CREATE INDEX "EventoDecimoTerceiro_empresaClienteId_ano_escritorioId_idx" ON "EventoDecimoTerceiro"("empresaClienteId", "ano", "escritorioId");
CREATE INDEX "RescisaoCalculo_escritorioId_vinculoId_criadoEm_idx" ON "RescisaoCalculo"("escritorioId", "vinculoId", "criadoEm");

ALTER TABLE "EventoDecimoTerceiro" ADD CONSTRAINT "EventoDecimoTerceiro_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "EventoDecimoTerceiro" ADD CONSTRAINT "EventoDecimoTerceiro_vinculoId_escritorioId_empresaCli_fkey" FOREIGN KEY ("vinculoId", "escritorioId", "empresaClienteId") REFERENCES "Vinculo"("id", "escritorioId", "empresaClienteId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "EventoDecimoTerceiro" ADD CONSTRAINT "EventoDecimoTerceiro_criadoPorId_escritorioId_fkey" FOREIGN KEY ("criadoPorId", "escritorioId") REFERENCES "Usuario"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RescisaoCalculo" ADD CONSTRAINT "RescisaoCalculo_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RescisaoCalculo" ADD CONSTRAINT "RescisaoCalculo_vinculoId_escritorioId_empresaCli_fkey" FOREIGN KEY ("vinculoId", "escritorioId", "empresaClienteId") REFERENCES "Vinculo"("id", "escritorioId", "empresaClienteId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RescisaoCalculo" ADD CONSTRAINT "RescisaoCalculo_criadoPorId_escritorioId_fkey" FOREIGN KEY ("criadoPorId", "escritorioId") REFERENCES "Usuario"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;

REVOKE ALL ON "EventoDecimoTerceiro", "RescisaoCalculo" FROM praxis_rh_app;
GRANT SELECT, INSERT ON "EventoDecimoTerceiro" TO praxis_rh_app;
GRANT SELECT, INSERT ON "RescisaoCalculo" TO praxis_rh_app;

ALTER TABLE "EventoDecimoTerceiro" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "EventoDecimoTerceiro" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "EventoDecimoTerceiro" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));

ALTER TABLE "RescisaoCalculo" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "RescisaoCalculo" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "RescisaoCalculo" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));
