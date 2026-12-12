-- ASO como objeto do DP (design fase 2, task 3): resultado, emissor e observacao sao dado de
-- saude e vao cifrados (AAD canonico por coluna). Correcao e por append: a linha corrigida e
-- inserida com corrigindoId apontando para a original; nada se apaga nem se regrava.
-- Grants: SELECT, INSERT + UPDATE so em arquivoId (anexo anexado depois, task 6); nada de DELETE.

CREATE TABLE "Aso" (
    "id" TEXT NOT NULL,
    "escritorioId" TEXT NOT NULL,
    "empresaClienteId" TEXT NOT NULL,
    "vinculoId" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "realizadaEm" DATE NOT NULL,
    "resultadoCifrada" TEXT NOT NULL,
    "emissorCifrada" TEXT NOT NULL,
    "observacaoCifrada" TEXT,
    "arquivoId" TEXT,
    "corrigindoId" TEXT,
    "criadoPorId" TEXT NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Aso_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Aso_tipo_check" CHECK ("tipo" IN ('ADMISSIONAL', 'PERIODICO', 'RETORNO', 'MUDANCA_RISCO', 'DEMISSIONAL')),
    CONSTRAINT "Aso_resultado_check" CHECK ("resultadoCifrada" <> ''),
    CONSTRAINT "Aso_emissor_check" CHECK ("emissorCifrada" <> ''),
    CONSTRAINT "Aso_nao_corrige_a_si_mesma" CHECK ("corrigindoId" IS NULL OR "corrigindoId" <> "id")
);

CREATE UNIQUE INDEX "Aso_id_escritorioId_key" ON "Aso"("id", "escritorioId");
CREATE INDEX "Aso_escritorioId_vinculoId_realizadaEm_idx" ON "Aso"("escritorioId", "vinculoId", "realizadaEm");
CREATE INDEX "Aso_arquivoId_idx" ON "Aso"("arquivoId");
CREATE INDEX "Aso_corrigindoId_idx" ON "Aso"("corrigindoId");

ALTER TABLE "Aso" ADD CONSTRAINT "Aso_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Aso" ADD CONSTRAINT "Aso_empresaClienteId_escritorioId_fkey" FOREIGN KEY ("empresaClienteId", "escritorioId") REFERENCES "EmpresaCliente"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Aso" ADD CONSTRAINT "Aso_vinculoId_escritorioId_empresaClienteId_fkey" FOREIGN KEY ("vinculoId", "escritorioId", "empresaClienteId") REFERENCES "Vinculo"("id", "escritorioId", "empresaClienteId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Aso" ADD CONSTRAINT "Aso_arquivoId_escritorioId_fkey" FOREIGN KEY ("arquivoId", "escritorioId") REFERENCES "Arquivo"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Aso" ADD CONSTRAINT "Aso_corrigindoId_escritorioId_fkey" FOREIGN KEY ("corrigindoId", "escritorioId") REFERENCES "Aso"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Aso" ADD CONSTRAINT "Aso_criadoPorId_escritorioId_fkey" FOREIGN KEY ("criadoPorId", "escritorioId") REFERENCES "Usuario"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;

REVOKE ALL ON "Aso" FROM praxis_rh_app;
GRANT SELECT, INSERT ON "Aso" TO praxis_rh_app;
GRANT UPDATE ("arquivoId") ON "Aso" TO praxis_rh_app;

ALTER TABLE "Aso" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Aso" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "Aso" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));
