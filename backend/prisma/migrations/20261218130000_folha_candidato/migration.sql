-- Dados de folha do candidato (16a): staging por pessoa e escritorio, gravado pelo candidato na
-- rota publica. PIS, banco e dependentes sao cifrados (JSON cifrado nas colunas *Cifrado); escolaridade
-- e lista fechada em CHECK. O mestre de folha nao e tocado aqui (16b).

CREATE TABLE "FolhaCandidato" (
    "id" TEXT NOT NULL,
    "escritorioId" TEXT NOT NULL,
    "pessoaId" TEXT NOT NULL,
    "pisCifrado" TEXT,
    "bancoCifrado" TEXT,
    "dependentesCifrado" TEXT,
    "escolaridade" TEXT,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "FolhaCandidato_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "FolhaCandidato_escolaridade_check" CHECK ("escolaridade" IN ('ANALFABETO', 'FUNDAMENTAL_INCOMPLETO', 'FUNDAMENTAL_COMPLETO', 'MEDIO_INCOMPLETO', 'MEDIO_COMPLETO', 'SUPERIOR_INCOMPLETO', 'SUPERIOR_COMPLETO', 'POS_GRADUACAO', 'MESTRADO', 'DOUTORADO'))
);

CREATE UNIQUE INDEX "FolhaCandidato_id_escritorioId_key" ON "FolhaCandidato"("id", "escritorioId");
CREATE UNIQUE INDEX "FolhaCandidato_pessoaId_escritorioId_key" ON "FolhaCandidato"("pessoaId", "escritorioId");

ALTER TABLE "FolhaCandidato" ADD CONSTRAINT "FolhaCandidato_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FolhaCandidato" ADD CONSTRAINT "FolhaCandidato_pessoaId_escritorioId_fkey" FOREIGN KEY ("pessoaId", "escritorioId") REFERENCES "Pessoa"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;

REVOKE ALL ON "FolhaCandidato" FROM praxis_rh_app;
GRANT SELECT, INSERT, UPDATE ON "FolhaCandidato" TO praxis_rh_app;

ALTER TABLE "FolhaCandidato" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "FolhaCandidato" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "FolhaCandidato" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));
