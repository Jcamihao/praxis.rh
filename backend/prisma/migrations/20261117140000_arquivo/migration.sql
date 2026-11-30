-- Armazenamento de documentos cifrados (tarefa 5). O conteudo e a string v1... de cifrarBytes,
-- guardada como bytes UTF-8. A camada nao valida tamanho nem tipo: quem chama valida.

-- CreateTable
CREATE TABLE "Arquivo" (
    "id" TEXT NOT NULL,
    "escritorioId" TEXT NOT NULL,
    "conteudoCifrado" BYTEA NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Arquivo_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Arquivo_escritorioId_idx" ON "Arquivo"("escritorioId");

-- AddForeignKey: escritorio sempre existe.
ALTER TABLE "Arquivo" ADD CONSTRAINT "Arquivo_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Privilegios minimos do runtime: le, grava e apaga. NADA de UPDATE: documento gravado nao muda.
-- REVOKE ALL antes do GRANT zera qualquer privilegio herdado (DEFAULT PRIVILEGES).
REVOKE ALL ON "Arquivo" FROM praxis_rh_app;
GRANT SELECT, INSERT, DELETE ON "Arquivo" TO praxis_rh_app;

-- RLS ENABLE + FORCE, como nas outras tabelas com escritorioId. O dono tambem fica sujeito
-- (a limpeza de teste roda com o contexto do escritorio).
ALTER TABLE "Arquivo" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Arquivo" FORCE ROW LEVEL SECURITY;

-- NULLIF: '' (resto do set_config LOCAL no pool) vira NULL e nao casa linha nenhuma.
-- FOR ALL cobre SELECT, INSERT e DELETE. WITH CHECK barra INSERT de outro escritorio.
CREATE POLICY tenant_isolation ON "Arquivo" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));
