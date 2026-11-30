-- Modulos contratados pelo escritorio (Tarefa 8). Uma linha por (escritorio, modulo).
-- Desligar NUNCA apaga a linha: so muda `ativo`. Dado do escritorio continua la.
-- Lista fechada: o CHECK espelha MODULOS em src/modulos/modulos.service.ts (mudar os dois juntos).

-- CreateTable
CREATE TABLE "ModuloEscritorio" (
    "escritorioId" TEXT NOT NULL,
    "modulo" TEXT NOT NULL,
    "ativo" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "ModuloEscritorio_pkey" PRIMARY KEY ("escritorioId","modulo"),
    CONSTRAINT "ModuloEscritorio_modulo_check" CHECK ("modulo" IN ('PESSOAS', 'ADMISSAO'))
);

-- AddForeignKey: escritorio sempre existe.
ALTER TABLE "ModuloEscritorio" ADD CONSTRAINT "ModuloEscritorio_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Privilegios do runtime (praxis_rh_app): le, cria e so muda `ativo`. SEM DELETE (so o dono apaga,
-- na limpeza de teste). Nenhuma outra coluna e atualizavel pelo app.
REVOKE ALL ON "ModuloEscritorio" FROM praxis_rh_app;
GRANT SELECT, INSERT ON "ModuloEscritorio" TO praxis_rh_app;
GRANT UPDATE ("ativo") ON "ModuloEscritorio" TO praxis_rh_app;

-- RLS ENABLE + FORCE, como nas outras tabelas com escritorioId. NULLIF: sem contexto = zero linhas.
-- WITH CHECK: nao grava linha de outro escritorio.
ALTER TABLE "ModuloEscritorio" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ModuloEscritorio" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "ModuloEscritorio" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));
