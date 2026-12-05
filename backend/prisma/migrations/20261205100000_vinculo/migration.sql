-- Vinculo (pessoas): vinculo de trabalho de uma pessoa com uma empresa-cliente.
-- Cargo e texto (1 a 120). dataAdmissao e dataDesligamento sao dia civil (DATE). Situacao derivada no app.
-- admissaoId e opcional: FK composta com escritorioId, como as demais filhas. Admissao gera no maximo um vinculo.

-- CreateTable
CREATE TABLE "Vinculo" (
    "id" TEXT NOT NULL,
    "escritorioId" TEXT NOT NULL,
    "pessoaId" TEXT NOT NULL,
    "empresaClienteId" TEXT NOT NULL,
    "cargo" TEXT NOT NULL,
    "dataAdmissao" DATE NOT NULL,
    "dataDesligamento" DATE,
    "admissaoId" TEXT,
    "criadoPorId" TEXT NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Vinculo_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Vinculo_cargo_tamanho_check" CHECK (char_length("cargo") BETWEEN 1 AND 120),
    CONSTRAINT "Vinculo_datas_check" CHECK ("dataDesligamento" IS NULL OR "dataDesligamento" >= "dataAdmissao")
);

-- CreateIndex: par (id, escritorioId) e alvo de FK; uma admissao so gera um vinculo.
CREATE UNIQUE INDEX "Vinculo_id_escritorioId_key" ON "Vinculo"("id", "escritorioId");
CREATE UNIQUE INDEX "Vinculo_admissaoId_escritorioId_key" ON "Vinculo"("admissaoId", "escritorioId");
CREATE INDEX "Vinculo_escritorioId_pessoaId_idx" ON "Vinculo"("escritorioId", "pessoaId");
CREATE INDEX "Vinculo_escritorioId_empresaClienteId_idx" ON "Vinculo"("escritorioId", "empresaClienteId");

-- Um vinculo ATIVO por pessoa e empresa. Indice parcial: o Prisma nao o declara no schema (ver schema.prisma).
CREATE UNIQUE INDEX "Vinculo_ativo_por_empresa_key" ON "Vinculo"("escritorioId", "pessoaId", "empresaClienteId") WHERE "dataDesligamento" IS NULL;

-- AddForeignKey: escritorio sempre existe.
ALTER TABLE "Vinculo" ADD CONSTRAINT "Vinculo_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey: pessoa e empresa do mesmo escritorio.
ALTER TABLE "Vinculo" ADD CONSTRAINT "Vinculo_pessoaId_escritorioId_fkey" FOREIGN KEY ("pessoaId", "escritorioId") REFERENCES "Pessoa"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Vinculo" ADD CONSTRAINT "Vinculo_empresaClienteId_escritorioId_fkey" FOREIGN KEY ("empresaClienteId", "escritorioId") REFERENCES "EmpresaCliente"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey: admissao (opcional; MATCH SIMPLE, sem admissaoId nao confere) e usuario do mesmo escritorio.
ALTER TABLE "Vinculo" ADD CONSTRAINT "Vinculo_admissaoId_escritorioId_fkey" FOREIGN KEY ("admissaoId", "escritorioId") REFERENCES "Admissao"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Vinculo" ADD CONSTRAINT "Vinculo_criadoPorId_escritorioId_fkey" FOREIGN KEY ("criadoPorId", "escritorioId") REFERENCES "Usuario"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Privilegios minimos do runtime (praxis_rh_app). Le e cria; sem DELETE (vinculo nao se apaga, desliga).
-- UPDATE so em cargo e dataDesligamento: dataAdmissao, admissaoId e criadoPorId nunca mudam pelo app.
REVOKE ALL ON "Vinculo" FROM praxis_rh_app;
GRANT SELECT, INSERT ON "Vinculo" TO praxis_rh_app;
GRANT UPDATE ("cargo", "dataDesligamento") ON "Vinculo" TO praxis_rh_app;

-- RLS ENABLE + FORCE. NULLIF: sem contexto = zero linhas. WITH CHECK: nao grava linha de outro escritorio.
ALTER TABLE "Vinculo" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Vinculo" FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON "Vinculo" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));

-- Pessoa: o PATCH de cadastro (pessoas) corrige o nome. Grant aditivo: os demais campos seguem como estavam.
GRANT UPDATE ("nome") ON "Pessoa" TO praxis_rh_app;
