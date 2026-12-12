-- PGR resumido por empresa/funcao (design fase 2, task 9): os agentes sao dado de saude
-- (cifrados). Sem DELETE para o app: historico se corrige por UPDATE (grant cirurgico).

CREATE TABLE "PgrResumo" (
    "id" TEXT NOT NULL,
    "escritorioId" TEXT NOT NULL,
    "empresaClienteId" TEXT NOT NULL,
    "cargo" TEXT,
    "risco" TEXT NOT NULL,
    "agentesCifrada" TEXT NOT NULL,
    "atualizadoPorId" TEXT NOT NULL,
    "atualizadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PgrResumo_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PgrResumo_risco_check" CHECK ("risco" IN ('GRAU_1', 'GRAU_2', 'GRAU_3', 'GRAU_4')),
    CONSTRAINT "PgrResumo_agentes_check" CHECK ("agentesCifrada" <> '')
);

CREATE UNIQUE INDEX "PgrResumo_id_escritorioId_key" ON "PgrResumo"("id", "escritorioId");
CREATE INDEX "PgrResumo_escritorioId_empresaClienteId_cargo_idx" ON "PgrResumo"("escritorioId", "empresaClienteId", "cargo");

ALTER TABLE "PgrResumo" ADD CONSTRAINT "PgrResumo_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PgrResumo" ADD CONSTRAINT "PgrResumo_empresaClienteId_escritorioId_fkey" FOREIGN KEY ("empresaClienteId", "escritorioId") REFERENCES "EmpresaCliente"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PgrResumo" ADD CONSTRAINT "PgrResumo_atualizadoPorId_escritorioId_fkey" FOREIGN KEY ("atualizadoPorId", "escritorioId") REFERENCES "Usuario"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;

REVOKE ALL ON "PgrResumo" FROM praxis_rh_app;
GRANT SELECT, INSERT ON "PgrResumo" TO praxis_rh_app;
GRANT UPDATE ("risco", "agentesCifrada", "atualizadoPorId", "atualizadoEm") ON "PgrResumo" TO praxis_rh_app;

ALTER TABLE "PgrResumo" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PgrResumo" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "PgrResumo" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));
