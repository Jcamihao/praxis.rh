-- Afastamento como objeto do DP (plano fase 1, task 3): especie e observacao cifradas,
-- origem opcional no atestado, prorrogoes imutaveis. Grants minimios: UPDATE so em
-- Afastamento.fim/atualizadoEm (derivacao das prorrogoes); nada de DELETE.

CREATE TABLE "Afastamento" (
    "id" TEXT NOT NULL,
    "escritorioId" TEXT NOT NULL,
    "empresaClienteId" TEXT NOT NULL,
    "vinculoId" TEXT NOT NULL,
    "ausenciaOrigemId" TEXT,
    "especieCifrada" TEXT NOT NULL,
    "observacaoCifrada" TEXT,
    "inicio" DATE NOT NULL,
    "fim" DATE,
    "criadoPorId" TEXT NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Afastamento_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Afastamento_fim_check" CHECK ("fim" IS NULL OR "fim" >= "inicio"),
    CONSTRAINT "Afastamento_especie_check" CHECK ("especieCifrada" <> '')
);

CREATE TABLE "AfastamentoProrrogacao" (
    "id" TEXT NOT NULL,
    "escritorioId" TEXT NOT NULL,
    "afastamentoId" TEXT NOT NULL,
    "inicio" DATE NOT NULL,
    "fim" DATE NOT NULL,
    "criadoPorId" TEXT NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AfastamentoProrrogacao_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "AfastamentoProrrogacao_periodo_check" CHECK ("fim" >= "inicio")
);

CREATE UNIQUE INDEX "Afastamento_id_escritorioId_key" ON "Afastamento"("id", "escritorioId");
CREATE INDEX "Afastamento_escritorioId_vinculoId_inicio_idx" ON "Afastamento"("escritorioId", "vinculoId", "inicio");
CREATE INDEX "Afastamento_ausenciaOrigemId_idx" ON "Afastamento"("ausenciaOrigemId");
CREATE UNIQUE INDEX "AfastamentoProrrogacao_id_escritorioId_key" ON "AfastamentoProrrogacao"("id", "escritorioId");
CREATE INDEX "AfastamentoProrrogacao_afastamentoId_inicio_idx" ON "AfastamentoProrrogacao"("afastamentoId", "inicio");

ALTER TABLE "Afastamento" ADD CONSTRAINT "Afastamento_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Afastamento" ADD CONSTRAINT "Afastamento_empresaClienteId_escritorioId_fkey" FOREIGN KEY ("empresaClienteId", "escritorioId") REFERENCES "EmpresaCliente"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Afastamento" ADD CONSTRAINT "Afastamento_vinculoId_escritorioId_empresaClienteId_fkey" FOREIGN KEY ("vinculoId", "escritorioId", "empresaClienteId") REFERENCES "Vinculo"("id", "escritorioId", "empresaClienteId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Afastamento" ADD CONSTRAINT "Afastamento_ausenciaOrigemId_escritorioId_fkey" FOREIGN KEY ("ausenciaOrigemId", "escritorioId") REFERENCES "Ausencia"("id", "escritorioId") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Afastamento" ADD CONSTRAINT "Afastamento_criadoPorId_escritorioId_fkey" FOREIGN KEY ("criadoPorId", "escritorioId") REFERENCES "Usuario"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AfastamentoProrrogacao" ADD CONSTRAINT "AfastamentoProrrogacao_afastamentoId_escritorioId_fkey" FOREIGN KEY ("afastamentoId", "escritorioId") REFERENCES "Afastamento"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AfastamentoProrrogacao" ADD CONSTRAINT "AfastamentoProrrogacao_criadoPorId_escritorioId_fkey" FOREIGN KEY ("criadoPorId", "escritorioId") REFERENCES "Usuario"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;

REVOKE ALL ON "Afastamento", "AfastamentoProrrogacao" FROM praxis_rh_app;
GRANT SELECT, INSERT ON "Afastamento" TO praxis_rh_app;
GRANT UPDATE ("fim", "atualizadoEm") ON "Afastamento" TO praxis_rh_app;
GRANT SELECT, INSERT ON "AfastamentoProrrogacao" TO praxis_rh_app;

ALTER TABLE "Afastamento" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Afastamento" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "Afastamento" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));

ALTER TABLE "AfastamentoProrrogacao" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AfastamentoProrrogacao" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "AfastamentoProrrogacao" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));
