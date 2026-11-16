-- CreateEnum
CREATE TYPE "Papel" AS ENUM ('ADMIN', 'ANALISTA');

-- CreateTable
CREATE TABLE "Escritorio" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Escritorio_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Usuario" (
    "id" TEXT NOT NULL,
    "escritorioId" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "senhaHash" TEXT NOT NULL,
    "papel" "Papel" NOT NULL DEFAULT 'ANALISTA',
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Usuario_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Usuario_email_key" ON "Usuario"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Usuario_id_escritorioId_key" ON "Usuario"("id", "escritorioId");

-- AddForeignKey
ALTER TABLE "Usuario" ADD CONSTRAINT "Usuario_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Isolamento por escritorio (RLS). Roda como praxis_rh_owner (dono das tabelas).
-- FORCE: sem ele o dono das tabelas ignora as policies. Com FORCE o dono tambem fica
-- sujeito: migration de DADOS e limpeza de teste precisam de contexto de escritorio.
ALTER TABLE "Escritorio" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Escritorio" FORCE ROW LEVEL SECURITY;
ALTER TABLE "Usuario" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Usuario" FORCE ROW LEVEL SECURITY;

-- NULLIF: depois de um set_config LOCAL a conexao do pool devolve '' (nao NULL).
-- '' vira NULL e nao casa nenhuma linha. Sem contexto = zero linhas, sem erro.
-- WITH CHECK: barra INSERT/UPDATE que grave linha de outro escritorio.
CREATE POLICY tenant_isolation ON "Escritorio" FOR ALL
  USING ("id" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("id" = NULLIF(current_setting('app.current_escritorio_id', true), ''));

CREATE POLICY tenant_isolation ON "Usuario" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));

-- login_lookup: no login o usuario ainda nao tem escritorio no contexto. So SELECT, so a linha
-- do e-mail posto em app.login_email (apenas TenantPrismaService.runLogin faz isso).
CREATE POLICY login_lookup ON "Usuario" FOR SELECT
  USING ("email" = NULLIF(current_setting('app.login_email', true), ''));

-- Privilegios minimos do runtime (praxis_rh_app): nao e dono, nao tem DELETE em nada, nao
-- tem TRUNCATE nem DDL. REVOKE ALL antes do GRANT para zerar qualquer privilegio herdado.
REVOKE ALL ON "Escritorio" FROM praxis_rh_app;
REVOKE ALL ON "Usuario" FROM praxis_rh_app;
GRANT SELECT, INSERT ON "Escritorio" TO praxis_rh_app;
GRANT SELECT, INSERT ON "Usuario" TO praxis_rh_app;
-- Usuario so muda senha e ativo. Escritorio e nome, papel e e-mail nao mudam pelo app.
GRANT UPDATE ("senhaHash", "ativo") ON "Usuario" TO praxis_rh_app;
