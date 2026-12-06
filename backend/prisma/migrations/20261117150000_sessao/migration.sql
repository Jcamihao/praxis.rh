-- Sessao com refresh rotativo (Tarefa 7). Cada linha e UMA geracao do refresh; `familia` e um login.
-- A rotacao marca a geracao antiga em `usadoEm` e cria outra da MESMA familia. Apresentar uma
-- geracao ja usada = reuso: a familia inteira e revogada (`revogadaEm`). So o SHA-256 do refresh
-- (hex, 64 caracteres) vai ao banco: o token cru (base64url) nunca cabe na coluna.

-- CreateTable
CREATE TABLE "Sessao" (
    "id" TEXT NOT NULL,
    "escritorioId" TEXT NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "familia" TEXT NOT NULL,
    "hashRefresh" TEXT NOT NULL,
    "expiraEm" TIMESTAMP(3) NOT NULL,
    "usadoEm" TIMESTAMP(3),
    "revogadaEm" TIMESTAMP(3),
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Sessao_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Sessao_hashRefresh_check" CHECK ("hashRefresh" ~ '^[0-9a-f]{64}$')
);

-- CreateIndex
CREATE UNIQUE INDEX "Sessao_hashRefresh_key" ON "Sessao"("hashRefresh");

-- CreateIndex
CREATE INDEX "Sessao_escritorioId_usuarioId_idx" ON "Sessao"("escritorioId", "usuarioId");

-- CreateIndex
CREATE INDEX "Sessao_familia_idx" ON "Sessao"("familia");

-- AddForeignKey: escritorio sempre existe.
ALTER TABLE "Sessao" ADD CONSTRAINT "Sessao_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey: FK composta (usuarioId, escritorioId). A sessao e do usuario E do escritorio dele.
ALTER TABLE "Sessao" ADD CONSTRAINT "Sessao_usuarioId_escritorioId_fkey" FOREIGN KEY ("usuarioId", "escritorioId") REFERENCES "Usuario"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Privilegios do runtime (praxis_rh_app): cria, le e so muda o que a rotacao e o logout mudam.
-- SEM DELETE (retencao dessas linhas fica para a tarefa de LGPD).
REVOKE ALL ON "Sessao" FROM praxis_rh_app;
GRANT SELECT, INSERT ON "Sessao" TO praxis_rh_app;
GRANT UPDATE ("usadoEm", "revogadaEm") ON "Sessao" TO praxis_rh_app;

-- RLS ENABLE + FORCE. Sem contexto de escritorio, zero linhas (NULLIF, como nas outras tabelas).
ALTER TABLE "Sessao" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Sessao" FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON "Sessao" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));

-- Renovacao (sem sessao ainda): so a linha cujo hash e o `app.refresh_hash` da transacao, so SELECT.
-- Sem a variavel, a comparacao nao casa nunca. Achada a linha, quem renova assume o dono (lido da
-- propria linha) e a policy tenant_isolation passa a valer.
CREATE POLICY sessao_por_hash ON "Sessao" FOR SELECT
  USING ("hashRefresh" = NULLIF(current_setting('app.refresh_hash', true), ''));
