-- Task 10: linhas da folha (composicao do calculo), verbas gravadas com o tratamento do momento
-- e adiantamentos por competencia. Recalcular substitui linha+verbas (sem UPDATE ao papel app).

CREATE TYPE "TipoEventoVerba" AS ENUM ('PROVENTO', 'DEDUCAO');

CREATE TABLE "FolhaLinha" (
    "id" TEXT NOT NULL,
    "escritorioId" TEXT NOT NULL,
    "empresaClienteId" TEXT NOT NULL,
    "competenciaId" TEXT NOT NULL,
    "vinculoId" TEXT NOT NULL,
    "liquido" INTEGER NOT NULL,
    "baseInss" INTEGER NOT NULL,
    "baseIrrf" INTEGER NOT NULL,
    "baseFgts" INTEGER NOT NULL,
    "avisos" JSONB NOT NULL,
    "calculadaEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FolhaLinha_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "FolhaLinha_avisos_check" CHECK (jsonb_typeof("avisos") = 'array'),
    CONSTRAINT "FolhaLinha_baseInss_check" CHECK ("baseInss" >= 0),
    CONSTRAINT "FolhaLinha_baseIrrf_check" CHECK ("baseIrrf" >= 0),
    CONSTRAINT "FolhaLinha_baseFgts_check" CHECK ("baseFgts" >= 0)
);

CREATE TABLE "FolhaVerba" (
    "id" TEXT NOT NULL,
    "escritorioId" TEXT NOT NULL,
    "linhaId" TEXT NOT NULL,
    "codigo" TEXT NOT NULL,
    "evento" "TipoEventoVerba" NOT NULL,
    "valor" INTEGER NOT NULL,
    "base" INTEGER,
    "tratamento" JSONB NOT NULL,

    CONSTRAINT "FolhaVerba_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "FolhaVerba_valor_check" CHECK ("valor" >= 0 AND "valor" <= 2147483647),
    CONSTRAINT "FolhaVerba_base_check" CHECK ("base" IS NULL OR ("base" >= 0 AND "base" <= 2147483647)),
    CONSTRAINT "FolhaVerba_tratamento_check" CHECK (jsonb_typeof("tratamento") = 'object')
);

CREATE TABLE "AdiantamentoFolha" (
    "id" TEXT NOT NULL,
    "escritorioId" TEXT NOT NULL,
    "empresaClienteId" TEXT NOT NULL,
    "competenciaId" TEXT NOT NULL,
    "vinculoId" TEXT NOT NULL,
    "valor" INTEGER NOT NULL,
    "diaPlanejado" DATE,
    "criadoPorId" TEXT NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdiantamentoFolha_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "AdiantamentoFolha_valor_check" CHECK ("valor" >= 1 AND "valor" <= 2147483647)
);

CREATE UNIQUE INDEX "FolhaLinha_id_escritorioId_key" ON "FolhaLinha"("id", "escritorioId");
CREATE UNIQUE INDEX "FolhaLinha_competenciaId_vinculoId_key" ON "FolhaLinha"("competenciaId", "vinculoId");
CREATE INDEX "FolhaLinha_vinculoId_escritorioId_empresaClienteId_idx" ON "FolhaLinha"("vinculoId", "escritorioId", "empresaClienteId");
CREATE INDEX "FolhaVerba_linhaId_idx" ON "FolhaVerba"("linhaId");
CREATE INDEX "AdiantamentoFolha_competenciaId_vinculoId_idx" ON "AdiantamentoFolha"("competenciaId", "vinculoId");
CREATE INDEX "AdiantamentoFolha_vinculoId_escritorioId_empresaClienteId_idx" ON "AdiantamentoFolha"("vinculoId", "escritorioId", "empresaClienteId");

ALTER TABLE "FolhaLinha" ADD CONSTRAINT "FolhaLinha_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FolhaLinha" ADD CONSTRAINT "FolhaLinha_competenciaId_escritorioId_empresaClie_fkey" FOREIGN KEY ("competenciaId", "escritorioId", "empresaClienteId") REFERENCES "CompetenciaFolha"("id", "escritorioId", "empresaClienteId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FolhaLinha" ADD CONSTRAINT "FolhaLinha_vinculoId_escritorioId_empresaClienteI_fkey" FOREIGN KEY ("vinculoId", "escritorioId", "empresaClienteId") REFERENCES "Vinculo"("id", "escritorioId", "empresaClienteId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FolhaVerba" ADD CONSTRAINT "FolhaVerba_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FolhaVerba" ADD CONSTRAINT "FolhaVerba_linhaId_escritorioId_fkey" FOREIGN KEY ("linhaId", "escritorioId") REFERENCES "FolhaLinha"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AdiantamentoFolha" ADD CONSTRAINT "AdiantamentoFolha_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AdiantamentoFolha" ADD CONSTRAINT "AdiantamentoFolha_competenciaId_escritorioId_empresa_fkey" FOREIGN KEY ("competenciaId", "escritorioId", "empresaClienteId") REFERENCES "CompetenciaFolha"("id", "escritorioId", "empresaClienteId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AdiantamentoFolha" ADD CONSTRAINT "AdiantamentoFolha_vinculoId_escritorioId_empresaCli_fkey" FOREIGN KEY ("vinculoId", "escritorioId", "empresaClienteId") REFERENCES "Vinculo"("id", "escritorioId", "empresaClienteId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AdiantamentoFolha" ADD CONSTRAINT "AdiantamentoFolha_criadoPorId_escritorioId_fkey" FOREIGN KEY ("criadoPorId", "escritorioId") REFERENCES "Usuario"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;

REVOKE ALL ON "FolhaLinha", "FolhaVerba", "AdiantamentoFolha" FROM praxis_rh_app;
GRANT SELECT, INSERT, DELETE ON "FolhaLinha" TO praxis_rh_app;
GRANT SELECT, INSERT, DELETE ON "FolhaVerba" TO praxis_rh_app;
GRANT SELECT, INSERT ON "AdiantamentoFolha" TO praxis_rh_app;

ALTER TABLE "FolhaLinha" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "FolhaLinha" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "FolhaLinha" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));

ALTER TABLE "FolhaVerba" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "FolhaVerba" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "FolhaVerba" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));

ALTER TABLE "AdiantamentoFolha" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AdiantamentoFolha" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "AdiantamentoFolha" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));
