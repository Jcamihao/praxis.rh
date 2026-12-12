-- Excecao de desligamento em estabilidade de maternidade (item 9 dos conectores).
-- Registro IMUTAVEL: uma linha por desligamento feito com justa causa dentro da janela de estabilidade.
-- motivo CIFRADO pelo app (AAD aadDe('DesligamentoExcecao', 'motivo', id, escritorioId)); nunca texto puro.
-- A gravacao acontece na MESMA transacao do desligamento (falha no INSERT desfaz o desligamento).

-- CreateTable
CREATE TABLE "DesligamentoExcecao" (
    "id" TEXT NOT NULL,
    "escritorioId" TEXT NOT NULL,
    "vinculoId" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "motivo" TEXT NOT NULL,
    "dataDesligamento" DATE NOT NULL,
    "janelaFim" DATE NOT NULL,
    "criadoPorId" TEXT NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DesligamentoExcecao_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "DesligamentoExcecao_tipo_check" CHECK ("tipo" IN ('ESTABILIDADE_MATERNIDADE')),
    CONSTRAINT "DesligamentoExcecao_janela_check" CHECK ("janelaFim" >= "dataDesligamento")
);

-- CreateIndex
CREATE UNIQUE INDEX "DesligamentoExcecao_id_escritorioId_key" ON "DesligamentoExcecao"("id", "escritorioId");

-- CreateIndex
CREATE INDEX "DesligamentoExcecao_vinculoId_escritorioId_idx" ON "DesligamentoExcecao"("vinculoId", "escritorioId");

-- AddForeignKey
ALTER TABLE "DesligamentoExcecao" ADD CONSTRAINT "DesligamentoExcecao_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey: so vinculo do mesmo escritorio (FK composta).
ALTER TABLE "DesligamentoExcecao" ADD CONSTRAINT "DesligamentoExcecao_vinculoId_escritorioId_fkey" FOREIGN KEY ("vinculoId", "escritorioId") REFERENCES "Vinculo"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey: quem fez o desligamento, do mesmo escritorio.
ALTER TABLE "DesligamentoExcecao" ADD CONSTRAINT "DesligamentoExcecao_criadoPorId_escritorioId_fkey" FOREIGN KEY ("criadoPorId", "escritorioId") REFERENCES "Usuario"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Privilegios minimos do runtime (praxis_rh_app): so SELECT e INSERT. Sem UPDATE e sem DELETE.
REVOKE ALL ON "DesligamentoExcecao" FROM praxis_rh_app;
GRANT SELECT, INSERT ON "DesligamentoExcecao" TO praxis_rh_app;

-- RLS ENABLE + FORCE + tenant_isolation (padrao do repo).
ALTER TABLE "DesligamentoExcecao" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "DesligamentoExcecao" FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON "DesligamentoExcecao" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));
