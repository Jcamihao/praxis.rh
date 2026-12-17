-- Modulos por usuario (fatia 3b). Sem linhas = todos os modulos contratados do escritorio;
-- com linhas = so esses (vale para ANALISTA; ADMIN ignora). Regra em src/modulos/modulos-do-usuario.ts.
-- O CHECK espelha MODULOS em src/modulos/modulos.service.ts (mudar os dois juntos).

-- CreateTable
CREATE TABLE "UsuarioModulo" (
    "usuarioId" TEXT NOT NULL,
    "escritorioId" TEXT NOT NULL,
    "modulo" TEXT NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UsuarioModulo_pkey" PRIMARY KEY ("usuarioId", "modulo"),
    CONSTRAINT "UsuarioModulo_modulo_check" CHECK ("modulo" IN ('PESSOAS', 'ADMISSAO', 'FERIAS', 'PONTO', 'FOLHA', 'DP'))
);

-- CreateIndex
CREATE INDEX "UsuarioModulo_escritorioId_usuarioId_idx" ON "UsuarioModulo"("escritorioId", "usuarioId");

-- AddForeignKey: escritorio sempre existe.
ALTER TABLE "UsuarioModulo" ADD CONSTRAINT "UsuarioModulo_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey: FK composta (usuarioId, escritorioId). A restricao e do usuario E do escritorio dele.
ALTER TABLE "UsuarioModulo" ADD CONSTRAINT "UsuarioModulo_usuarioId_escritorioId_fkey" FOREIGN KEY ("usuarioId", "escritorioId") REFERENCES "Usuario"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Privilegios do runtime: le, grava e apaga a restricao. SEM UPDATE (troca = apaga e grava de novo).
REVOKE ALL ON "UsuarioModulo" FROM praxis_rh_app;
GRANT SELECT, INSERT, DELETE ON "UsuarioModulo" TO praxis_rh_app;

-- RLS ENABLE + FORCE. Sem contexto de escritorio, zero linhas (NULLIF, como nas outras tabelas).
ALTER TABLE "UsuarioModulo" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "UsuarioModulo" FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON "UsuarioModulo" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));
