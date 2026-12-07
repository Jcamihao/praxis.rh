-- Convencao coletiva por empresa cliente + ponte do mestre para a convenio escolhida (task 4).
-- Ver models no schema.prisma. Parametros: JSONB validado no service (chave desconhecida = 422).

-- CreateTable
CREATE TABLE "ConvencaoFolha" (
    "id" TEXT NOT NULL,
    "escritorioId" TEXT NOT NULL,
    "empresaClienteId" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "de" DATE NOT NULL,
    "ate" DATE,
    "parametros" JSONB NOT NULL,
    "arquivoId" TEXT,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ConvencaoFolha_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ConvencaoFolha_id_escritorioId_key" ON "ConvencaoFolha"("id", "escritorioId");

-- CreateIndex
CREATE INDEX "ConvencaoFolha_escritorioId_empresaClienteId_de_idx" ON "ConvencaoFolha"("escritorioId", "empresaClienteId", "de");

-- AddForeignKey
ALTER TABLE "ConvencaoFolha" ADD CONSTRAINT "ConvencaoFolha_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey: convenio pertence a uma empresa do proprio escritorio (FK composta).
ALTER TABLE "ConvencaoFolha" ADD CONSTRAINT "ConvencaoFolha_empresaClienteId_escritorioId_fkey" FOREIGN KEY ("empresaClienteId", "escritorioId") REFERENCES "EmpresaCliente"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey: texto da convencao (upload opcional, armazenamento padrao do app).
ALTER TABLE "ConvencaoFolha" ADD CONSTRAINT "ConvencaoFolha_arquivoId_escritorioId_fkey" FOREIGN KEY ("arquivoId", "escritorioId") REFERENCES "Arquivo"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AlterTable: mestre escolhe a convencao do calculo.
ALTER TABLE "MestreFolha" ADD COLUMN "convencaoFolhaId" TEXT;

-- AddForeignKey
ALTER TABLE "MestreFolha" ADD CONSTRAINT "MestreFolha_convencaoFolhaId_escritorioId_fkey" FOREIGN KEY ("convencaoFolhaId", "escritorioId") REFERENCES "ConvencaoFolha"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Privilegios minimos do runtime (praxis_rh_app). Empresa e chaves nao mudam por UPDATE; DELETE nao
-- existe por rota (vigencia se encerra com `ate`). No mestre, a ponte nova entra no UPDATE por coluna.
REVOKE ALL ON "ConvencaoFolha" FROM praxis_rh_app;
GRANT SELECT, INSERT ON "ConvencaoFolha" TO praxis_rh_app;
GRANT UPDATE ("nome", "de", "ate", "parametros", "arquivoId", "atualizadoEm") ON "ConvencaoFolha" TO praxis_rh_app;

GRANT UPDATE ("convencaoFolhaId") ON "MestreFolha" TO praxis_rh_app;

-- RLS ENABLE + FORCE + tenant_isolation (padrao do repo).
ALTER TABLE "ConvencaoFolha" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ConvencaoFolha" FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON "ConvencaoFolha" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));
