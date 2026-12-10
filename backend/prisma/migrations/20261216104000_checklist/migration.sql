-- Checklist de admissao persistido (plano DP fase 1, task 6; spec bloco B). Tres tabelas:
-- o checklist instanciado (um por evento), os passos com data-alvo gravada, e o parametro da
-- empresa sobre o template do sistema. Grants: Checklist so leitura+insercao (a linha-mae e
-- imutavel); ChecklistPasso ganha UPDATE limitado as duas colunas de conclusao (o historico
-- de quem marcou fica na auditoria); ChecklistParametro e so leitura para a app (escrita do
-- dono, via migration/comando). Nada de DELETE para o papel app.

CREATE TABLE "Checklist" (
    "id" TEXT NOT NULL,
    "escritorioId" TEXT NOT NULL,
    "empresaClienteId" TEXT NOT NULL,
    "templateCodigo" TEXT NOT NULL,
    "evento" TEXT NOT NULL,
    "eventoId" TEXT NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Checklist_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Checklist_evento_check" CHECK ("evento" IN ('ADMISSAO')),
    CONSTRAINT "Checklist_template_check" CHECK ("templateCodigo" <> '')
);

CREATE TABLE "ChecklistPasso" (
    "id" TEXT NOT NULL,
    "escritorioId" TEXT NOT NULL,
    "checklistId" TEXT NOT NULL,
    "codigo" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "alvoEm" DATE NOT NULL,
    "papel" TEXT NOT NULL,
    "feitoEm" TIMESTAMP(3),
    "feitoPorId" TEXT,
    CONSTRAINT "ChecklistPasso_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ChecklistPasso_papel_check" CHECK ("papel" IN ('ADMIN', 'ANALISTA')),
    CONSTRAINT "ChecklistPasso_conclusao_check" CHECK (("feitoEm" IS NULL) = ("feitoPorId" IS NULL))
);

CREATE TABLE "ChecklistParametro" (
    "id" TEXT NOT NULL,
    "escritorioId" TEXT NOT NULL,
    "empresaClienteId" TEXT NOT NULL,
    "templateCodigo" TEXT NOT NULL,
    "desativados" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "offsetsDias" JSONB NOT NULL DEFAULT '{}',
    "atualizadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ChecklistParametro_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ChecklistParametro_offsets_check" CHECK (jsonb_typeof("offsetsDias") = 'object')
);

CREATE UNIQUE INDEX "Checklist_id_escritorioId_key" ON "Checklist"("id", "escritorioId");
CREATE UNIQUE INDEX "Checklist_escritorioId_templateCodigo_evento_eventoId_key" ON "Checklist"("escritorioId", "templateCodigo", "evento", "eventoId");
CREATE INDEX "Checklist_escritorioId_evento_idx" ON "Checklist"("escritorioId", "evento");
CREATE UNIQUE INDEX "ChecklistPasso_checklistId_escritorioId_codigo_key" ON "ChecklistPasso"("checklistId", "escritorioId", "codigo");
CREATE UNIQUE INDEX "ChecklistPasso_id_escritorioId_key" ON "ChecklistPasso"("id", "escritorioId");
CREATE INDEX "ChecklistPasso_escritorioId_alvoEm_idx" ON "ChecklistPasso"("escritorioId", "alvoEm");
CREATE UNIQUE INDEX "ChecklistParametro_id_escritorioId_key" ON "ChecklistParametro"("id", "escritorioId");
CREATE UNIQUE INDEX "ChecklistParametro_escritorioId_empresaClienteId_templateCo_key" ON "ChecklistParametro"("escritorioId", "empresaClienteId", "templateCodigo");

ALTER TABLE "Checklist" ADD CONSTRAINT "Checklist_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Checklist" ADD CONSTRAINT "Checklist_empresaClienteId_escritorioId_fkey" FOREIGN KEY ("empresaClienteId", "escritorioId") REFERENCES "EmpresaCliente"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Checklist" ADD CONSTRAINT "Checklist_eventoId_escritorioId_fkey" FOREIGN KEY ("eventoId", "escritorioId") REFERENCES "Admissao"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ChecklistPasso" ADD CONSTRAINT "ChecklistPasso_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ChecklistPasso" ADD CONSTRAINT "ChecklistPasso_checklistId_escritorioId_fkey" FOREIGN KEY ("checklistId", "escritorioId") REFERENCES "Checklist"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ChecklistPasso" ADD CONSTRAINT "ChecklistPasso_feitoPorId_escritorioId_fkey" FOREIGN KEY ("feitoPorId", "escritorioId") REFERENCES "Usuario"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ChecklistParametro" ADD CONSTRAINT "ChecklistParametro_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ChecklistParametro" ADD CONSTRAINT "ChecklistParametro_empresaClienteId_escritorioId_fkey" FOREIGN KEY ("empresaClienteId", "escritorioId") REFERENCES "EmpresaCliente"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;

REVOKE ALL ON "Checklist", "ChecklistPasso", "ChecklistParametro" FROM praxis_rh_app;
GRANT SELECT, INSERT ON "Checklist" TO praxis_rh_app;
GRANT SELECT, INSERT ON "ChecklistPasso" TO praxis_rh_app;
GRANT UPDATE ("feitoEm", "feitoPorId") ON "ChecklistPasso" TO praxis_rh_app;
GRANT SELECT ON "ChecklistParametro" TO praxis_rh_app;

ALTER TABLE "Checklist" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Checklist" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "Checklist" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));

ALTER TABLE "ChecklistPasso" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ChecklistPasso" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "ChecklistPasso" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));

ALTER TABLE "ChecklistParametro" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ChecklistParametro" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "ChecklistParametro" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));
