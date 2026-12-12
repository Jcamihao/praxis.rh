-- Override de periodicidade NR-7 por empresa (design fase 2, task 7): alteracao de regra com
-- responsavel registrado. Append-only: correcao e nova linha com outro vigenteDesde — o grant
-- nao da UPDATE nem DELETE.

CREATE TABLE "PeriodicidadeOverride" (
    "id" TEXT NOT NULL,
    "escritorioId" TEXT NOT NULL,
    "empresaClienteId" TEXT NOT NULL,
    "codigo" TEXT NOT NULL,
    "vigenteDesde" DATE NOT NULL,
    "assinadoPorId" TEXT NOT NULL,
    "assinadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PeriodicidadeOverride_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PeriodicidadeOverride_codigo_check" CHECK ("codigo" IN ('PERIODICO_PADRAO', 'PERIODICO_EXPOSTO'))
);

CREATE UNIQUE INDEX "PeriodicidadeOverride_escritorioId_empresaClienteId_vig_key"
  ON "PeriodicidadeOverride"("escritorioId", "empresaClienteId", "vigenteDesde");

ALTER TABLE "PeriodicidadeOverride" ADD CONSTRAINT "PeriodicidadeOverride_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PeriodicidadeOverride" ADD CONSTRAINT "PeriodicidadeOverride_empresaClienteId_escritorioId_fkey" FOREIGN KEY ("empresaClienteId", "escritorioId") REFERENCES "EmpresaCliente"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PeriodicidadeOverride" ADD CONSTRAINT "PeriodicidadeOverride_assinadoPorId_escritorioId_fkey" FOREIGN KEY ("assinadoPorId", "escritorioId") REFERENCES "Usuario"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;

REVOKE ALL ON "PeriodicidadeOverride" FROM praxis_rh_app;
GRANT SELECT, INSERT ON "PeriodicidadeOverride" TO praxis_rh_app;

ALTER TABLE "PeriodicidadeOverride" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PeriodicidadeOverride" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "PeriodicidadeOverride" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));
