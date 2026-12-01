-- Pessoa (R1, Task 3). Dado pessoal cifrado: toda coluna de dado e text com o valor v1... cifrado pelo app
-- (AAD aadDe('Pessoa', coluna, id, escritorioId)). So nome e obrigatorio; cpf, rg, nascimento, endereco e
-- telefone chegam pelo candidato. Tem RLS como as demais tabelas com escritorioId.

-- CreateTable
CREATE TABLE "Pessoa" (
    "id" TEXT NOT NULL,
    "escritorioId" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "cpf" TEXT,
    "rg" TEXT,
    "nascimento" TEXT,
    "endereco" TEXT,
    "telefone" TEXT,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Pessoa_pkey" PRIMARY KEY ("id")
);

-- CreateIndex: par (id, escritorioId) e alvo das FKs compostas; a listagem le as mais recentes por escritorio.
CREATE UNIQUE INDEX "Pessoa_id_escritorioId_key" ON "Pessoa"("id", "escritorioId");
CREATE INDEX "Pessoa_escritorioId_criadoEm_idx" ON "Pessoa"("escritorioId", "criadoEm");

-- AddForeignKey: escritorio sempre existe.
ALTER TABLE "Pessoa" ADD CONSTRAINT "Pessoa_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Privilegios do runtime (praxis_rh_app). REVOKE ALL antes do GRANT zera qualquer privilegio herdado.
-- Pessoa: le e cria. Atualiza so os campos do candidato (cpf, rg, nascimento, endereco, telefone).
-- O nome nunca muda pelo app. Sem DELETE.
REVOKE ALL ON "Pessoa" FROM praxis_rh_app;
GRANT SELECT, INSERT ON "Pessoa" TO praxis_rh_app;
GRANT UPDATE ("cpf", "rg", "nascimento", "endereco", "telefone") ON "Pessoa" TO praxis_rh_app;

-- RLS ENABLE + FORCE. NULLIF: sem contexto = zero linhas. WITH CHECK: nao grava linha de outro escritorio.
ALTER TABLE "Pessoa" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Pessoa" FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON "Pessoa" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));
