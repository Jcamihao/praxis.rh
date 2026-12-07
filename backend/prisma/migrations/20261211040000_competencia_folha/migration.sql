CREATE TYPE "EstadoCompetencia" AS ENUM ('ABERTA', 'CONSOLIDADA', 'CALCULADA', 'FECHADA');

CREATE TABLE "CompetenciaFolha" (
    "id" TEXT NOT NULL,
    "escritorioId" TEXT NOT NULL,
    "empresaClienteId" TEXT NOT NULL,
    "ano" INTEGER NOT NULL,
    "mes" INTEGER NOT NULL,
    "estado" "EstadoCompetencia" NOT NULL DEFAULT 'ABERTA',
    "consolidadaEm" TIMESTAMP(3),
    "fechadaEm" TIMESTAMP(3),
    "motivoReabertura" TEXT,

    CONSTRAINT "CompetenciaFolha_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "CompetenciaFolha_ano_mes_check" CHECK ("ano" BETWEEN 1000 AND 9999 AND "mes" BETWEEN 1 AND 12)
);

CREATE TABLE "ConsolidacaoVinculo" (
    "id" TEXT NOT NULL,
    "escritorioId" TEXT NOT NULL,
    "empresaClienteId" TEXT NOT NULL,
    "competenciaId" TEXT NOT NULL,
    "vinculoId" TEXT NOT NULL,
    "dados" JSONB NOT NULL,
    "corrigidoEm" TIMESTAMP(3),

    CONSTRAINT "ConsolidacaoVinculo_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ConsolidacaoVinculo_dados_check" CHECK (
      jsonb_typeof("dados") = 'object'
      AND "dados" ? 'vinculoId'
      AND "dados"->'vinculoId' = to_jsonb("vinculoId")
    )
);

CREATE UNIQUE INDEX "CompetenciaFolha_empresaClienteId_ano_mes_escritorioId_key" ON "CompetenciaFolha"("empresaClienteId", "ano", "mes", "escritorioId");
CREATE UNIQUE INDEX "CompetenciaFolha_id_escritorioId_empresaClienteId_key" ON "CompetenciaFolha"("id", "escritorioId", "empresaClienteId");
CREATE UNIQUE INDEX "Vinculo_id_escritorioId_empresaClienteId_key" ON "Vinculo"("id", "escritorioId", "empresaClienteId");
CREATE UNIQUE INDEX "ConsolidacaoVinculo_competenciaId_vinculoId_key" ON "ConsolidacaoVinculo"("competenciaId", "vinculoId");
CREATE INDEX "ConsolidacaoVinculo_vinculoId_escritorioId_empresaClienteId_idx" ON "ConsolidacaoVinculo"("vinculoId", "escritorioId", "empresaClienteId");

ALTER TABLE "CompetenciaFolha" ADD CONSTRAINT "CompetenciaFolha_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CompetenciaFolha" ADD CONSTRAINT "CompetenciaFolha_empresaClienteId_escritorioId_fkey" FOREIGN KEY ("empresaClienteId", "escritorioId") REFERENCES "EmpresaCliente"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ConsolidacaoVinculo" ADD CONSTRAINT "ConsolidacaoVinculo_competenciaId_escritorioId_empresaClie_fkey" FOREIGN KEY ("competenciaId", "escritorioId", "empresaClienteId") REFERENCES "CompetenciaFolha"("id", "escritorioId", "empresaClienteId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ConsolidacaoVinculo" ADD CONSTRAINT "ConsolidacaoVinculo_vinculoId_escritorioId_empresaClienteI_fkey" FOREIGN KEY ("vinculoId", "escritorioId", "empresaClienteId") REFERENCES "Vinculo"("id", "escritorioId", "empresaClienteId") ON DELETE RESTRICT ON UPDATE CASCADE;

REVOKE ALL ON "CompetenciaFolha", "ConsolidacaoVinculo" FROM praxis_rh_app;
GRANT SELECT, INSERT ON "CompetenciaFolha" TO praxis_rh_app;
GRANT UPDATE ("estado", "consolidadaEm", "fechadaEm", "motivoReabertura") ON "CompetenciaFolha" TO praxis_rh_app;
GRANT SELECT, INSERT, DELETE ON "ConsolidacaoVinculo" TO praxis_rh_app;
GRANT UPDATE ("dados", "corrigidoEm") ON "ConsolidacaoVinculo" TO praxis_rh_app;

ALTER TABLE "CompetenciaFolha" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CompetenciaFolha" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "CompetenciaFolha" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));

ALTER TABLE "ConsolidacaoVinculo" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ConsolidacaoVinculo" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "ConsolidacaoVinculo" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));
