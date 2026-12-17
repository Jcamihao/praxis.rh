-- Convite de usuario (fatia 1a): link de uso unico para o primeiro acesso. So o hash do token vai ao banco.
-- Usuario pendente = ativo=false (o login recusa). Validade de 72 h na regra (src/convite).

-- CreateTable
CREATE TABLE "ConviteUsuario" (
    "id" TEXT NOT NULL,
    "escritorioId" TEXT NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "hashToken" TEXT NOT NULL,
    "expiraEm" TIMESTAMP(3) NOT NULL,
    "usadoEm" TIMESTAMP(3),
    "revogadoEm" TIMESTAMP(3),
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ConviteUsuario_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ConviteUsuario_hashToken_check" CHECK ("hashToken" ~ '^[0-9a-f]{64}$')
);

-- CreateIndex
CREATE UNIQUE INDEX "ConviteUsuario_id_escritorioId_key" ON "ConviteUsuario"("id", "escritorioId");
CREATE UNIQUE INDEX "ConviteUsuario_hashToken_key" ON "ConviteUsuario"("hashToken");
CREATE INDEX "ConviteUsuario_usuarioId_idx" ON "ConviteUsuario"("usuarioId");

-- AddForeignKey: escritorio sempre existe; o usuario do convite tem de ser do MESMO escritorio.
ALTER TABLE "ConviteUsuario" ADD CONSTRAINT "ConviteUsuario_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ConviteUsuario" ADD CONSTRAINT "ConviteUsuario_usuarioId_escritorioId_fkey" FOREIGN KEY ("usuarioId", "escritorioId") REFERENCES "Usuario"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Privilegios do runtime (praxis_rh_app). Sem DELETE. So marca uso e revogacao.
REVOKE ALL ON "ConviteUsuario" FROM praxis_rh_app;
GRANT SELECT, INSERT ON "ConviteUsuario" TO praxis_rh_app;
GRANT UPDATE ("usadoEm", "revogadoEm") ON "ConviteUsuario" TO praxis_rh_app;

-- RLS ENABLE + FORCE. Sem contexto de escritorio, zero linhas.
ALTER TABLE "ConviteUsuario" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ConviteUsuario" FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON "ConviteUsuario" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));

-- Rota publica do convite: so SELECT pela linha cujo hash e o app.convite_hash da transacao.
-- Achada a linha, quem aceita assume o escritorio lido dela e vale tenant_isolation.
CREATE POLICY convite_por_hash ON "ConviteUsuario" FOR SELECT
  USING ("hashToken" = NULLIF(current_setting('app.convite_hash', true), ''));
