-- Alteracao contratual como evento (item 14 dos conectores). Cada campo alterado vira uma linha.
-- Ordem de desempate: "sequencia" (identidade do banco, dentro do lock do vinculo), nunca o relogio.
-- Historico imutavel: o papel do app so le e grava (sem UPDATE nem DELETE). Sem backfill: vinculo antigo nao tem evento.

-- CreateTable
CREATE TABLE "VinculoAlteracao" (
    "id" TEXT NOT NULL,
    "sequencia" BIGINT GENERATED ALWAYS AS IDENTITY,
    "escritorioId" TEXT NOT NULL,
    "vinculoId" TEXT NOT NULL,
    "campo" TEXT NOT NULL,
    "valorAnterior" TEXT,
    "valorNovo" TEXT,
    "vigenteDesde" DATE NOT NULL,
    "criadoPorId" TEXT NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VinculoAlteracao_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "VinculoAlteracao_campo_check" CHECK ("campo" IN ('CARGO', 'AREA', 'GESTOR'))
);

-- CreateIndex
CREATE UNIQUE INDEX "VinculoAlteracao_sequencia_key" ON "VinculoAlteracao"("sequencia");

-- CreateIndex
CREATE UNIQUE INDEX "VinculoAlteracao_id_escritorioId_key" ON "VinculoAlteracao"("id", "escritorioId");

-- CreateIndex
CREATE INDEX "VinculoAlteracao_vinculoId_campo_vigenteDesde_idx" ON "VinculoAlteracao"("vinculoId", "campo", "vigenteDesde");

-- AddForeignKey
ALTER TABLE "VinculoAlteracao" ADD CONSTRAINT "VinculoAlteracao_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey: alteracao so de vinculo do mesmo escritorio (FK composta).
ALTER TABLE "VinculoAlteracao" ADD CONSTRAINT "VinculoAlteracao_vinculoId_escritorioId_fkey" FOREIGN KEY ("vinculoId", "escritorioId") REFERENCES "Vinculo"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey: quem registrou a alteracao, do mesmo escritorio.
ALTER TABLE "VinculoAlteracao" ADD CONSTRAINT "VinculoAlteracao_criadoPorId_escritorioId_fkey" FOREIGN KEY ("criadoPorId", "escritorioId") REFERENCES "Usuario"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Privilegios minimos do runtime (praxis_rh_app): so SELECT e INSERT. Sem UPDATE e sem DELETE.
REVOKE ALL ON "VinculoAlteracao" FROM praxis_rh_app;
GRANT SELECT, INSERT ON "VinculoAlteracao" TO praxis_rh_app;

-- RLS ENABLE + FORCE + tenant_isolation (padrao do repo).
ALTER TABLE "VinculoAlteracao" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "VinculoAlteracao" FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON "VinculoAlteracao" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));
