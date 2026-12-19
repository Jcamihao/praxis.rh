-- Registro imutavel de ajuste tardio: batida gravada ou apagada em competencia ja fechada.
-- Uma linha por evento (ALTEROU no PUT, EXCLUIU no DELETE). Nao reabre nem altera a folha.
CREATE TABLE "AjusteTardio" (
    "id" TEXT NOT NULL,
    "escritorioId" TEXT NOT NULL,
    "vinculoId" TEXT NOT NULL,
    "dia" DATE NOT NULL,
    "competencia" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AjusteTardio_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "AjusteTardio_tipo_check" CHECK ("tipo" IN ('ALTEROU', 'EXCLUIU')),
    CONSTRAINT "AjusteTardio_competencia_check" CHECK ("competencia" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$')
);

CREATE INDEX "AjusteTardio_escritorioId_vinculoId_criadoEm_idx" ON "AjusteTardio"("escritorioId", "vinculoId", "criadoEm");

ALTER TABLE "AjusteTardio" ADD CONSTRAINT "AjusteTardio_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AjusteTardio" ADD CONSTRAINT "AjusteTardio_vinculoId_escritorioId_fkey" FOREIGN KEY ("vinculoId", "escritorioId") REFERENCES "Vinculo"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Registro imutavel: o runtime so entra e le (sem UPDATE nem DELETE).
REVOKE ALL ON "AjusteTardio" FROM praxis_rh_app;
GRANT SELECT, INSERT ON "AjusteTardio" TO praxis_rh_app;

ALTER TABLE "AjusteTardio" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AjusteTardio" FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON "AjusteTardio" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));
