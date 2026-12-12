-- CAT (design fase 2, task 8): comunicacao de acidente, prazo de 1º dia util. A natureza e
-- dado de saude (cifrada). O link com o afastamento e referencial (SET NULL): afastamento
-- apagado no futuro nao apaga a comunicacao. Enviada e carimbo: UPDATE so em enviadoEm.

CREATE TABLE "Cat" (
    "id" TEXT NOT NULL,
    "escritorioId" TEXT NOT NULL,
    "empresaClienteId" TEXT NOT NULL,
    "vinculoId" TEXT NOT NULL,
    "ocorridoEm" TIMESTAMP(3) NOT NULL,
    "tipo" TEXT NOT NULL,
    "naturezaCifrada" TEXT NOT NULL,
    "afastamentoId" TEXT,
    "enviadoEm" DATE,
    "criadoPorId" TEXT NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Cat_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Cat_tipo_check" CHECK ("tipo" IN ('TRABALHO', 'TRAJE', 'DOENCA_OCUPACIONAL')),
    CONSTRAINT "Cat_natureza_check" CHECK ("naturezaCifrada" <> '')
);

CREATE UNIQUE INDEX "Cat_id_escritorioId_key" ON "Cat"("id", "escritorioId");
CREATE INDEX "Cat_escritorioId_vinculoId_criadoEm_idx" ON "Cat"("escritorioId", "vinculoId", "criadoEm");
CREATE INDEX "Cat_afastamentoId_idx" ON "Cat"("afastamentoId");

ALTER TABLE "Cat" ADD CONSTRAINT "Cat_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Cat" ADD CONSTRAINT "Cat_empresaClienteId_escritorioId_fkey" FOREIGN KEY ("empresaClienteId", "escritorioId") REFERENCES "EmpresaCliente"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Cat" ADD CONSTRAINT "Cat_vinculoId_escritorioId_empresaClienteId_fkey" FOREIGN KEY ("vinculoId", "escritorioId", "empresaClienteId") REFERENCES "Vinculo"("id", "escritorioId", "empresaClienteId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Cat" ADD CONSTRAINT "Cat_afastamentoId_escritorioId_fkey" FOREIGN KEY ("afastamentoId", "escritorioId") REFERENCES "Afastamento"("id", "escritorioId") ON DELETE SET NULL ("afastamentoId") ON UPDATE CASCADE;
ALTER TABLE "Cat" ADD CONSTRAINT "Cat_criadoPorId_escritorioId_fkey" FOREIGN KEY ("criadoPorId", "escritorioId") REFERENCES "Usuario"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;

REVOKE ALL ON "Cat" FROM praxis_rh_app;
GRANT SELECT, INSERT ON "Cat" TO praxis_rh_app;
GRANT UPDATE ("enviadoEm") ON "Cat" TO praxis_rh_app;

ALTER TABLE "Cat" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Cat" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "Cat" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));
