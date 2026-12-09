-- Outbox de e-mail transacional (mensageria). Ver model no schema.prisma.
-- Conteudo cifrado no service (AAD canônico); o banco só ve 'v1.*'.

-- CreateTable
CREATE TABLE "MensagemEmail" (
    "id" TEXT NOT NULL,
    "escritorioId" TEXT NOT NULL,
    "origem" TEXT NOT NULL,
    "referenciaId" TEXT,
    "diaChave" VARCHAR(10),
    "destinatarioCifrado" TEXT NOT NULL,
    "destinatarioMascara" TEXT NOT NULL,
    "assuntoCifrado" TEXT NOT NULL,
    "corpoCifrado" TEXT NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'FILA',
    "tentativas" INTEGER NOT NULL DEFAULT 0,
    "ultimoErro" TEXT,
    "enviadoEm" TIMESTAMP(3),
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MensagemEmail_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MensagemEmail_id_escritorioId_key" ON "MensagemEmail"("id", "escritorioId");

-- CreateIndex
CREATE INDEX "MensagemEmail_escritorioId_estado_idx" ON "MensagemEmail"("escritorioId", "estado");

-- CreateIndex
CREATE INDEX "MensagemEmail_escritorioId_criadoEm_idx" ON "MensagemEmail"("escritorioId", "criadoEm");

-- Indice parcial: dedupe de lembrete do dia (mesma origem+referencia+dia) so quando os dois existem.
-- Escritorio na chave: referenciaId e id do proprio tenant, nunca dependencia de unicidade global.
CREATE UNIQUE INDEX "MensagemEmail_dedupe_lembrete_unico" ON "MensagemEmail"("escritorioId", "origem", "referenciaId", "diaChave")
  WHERE "referenciaId" IS NOT NULL AND "diaChave" IS NOT NULL;

-- AddForeignKey
ALTER TABLE "MensagemEmail" ADD CONSTRAINT "MensagemEmail_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Privilegios minimos do runtime (praxis_rh_app). Conteudo imutavel depois de gravado: UPDATE só
-- na maquina de estados. DELETE nao existe (historico de envio). INSERT de linha ja cifrada.
REVOKE ALL ON "MensagemEmail" FROM praxis_rh_app;
GRANT SELECT, INSERT ON "MensagemEmail" TO praxis_rh_app;
GRANT UPDATE ("estado", "tentativas", "ultimoErro", "enviadoEm", "atualizadoEm") ON "MensagemEmail" TO praxis_rh_app;

-- RLS ENABLE + FORCE + tenant_isolation (padrao do repo).
ALTER TABLE "MensagemEmail" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "MensagemEmail" FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON "MensagemEmail" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));
