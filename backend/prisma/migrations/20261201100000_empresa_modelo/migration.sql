-- Empresas-clientes e modelos de documentos (R1, Task 2). Tudo carrega escritorioId e tem RLS.
-- Cada empresa tem um modelo (lista de tipos de documento exigidos). Os tipos padrao ficam em
-- src/modelos/tipos-padrao.ts; o banco so confere o formato do tipo e do CNPJ.

-- CreateTable
CREATE TABLE "EmpresaCliente" (
    "id" TEXT NOT NULL,
    "escritorioId" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "cnpj" TEXT NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmpresaCliente_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "EmpresaCliente_nome_check" CHECK (char_length("nome") BETWEEN 1 AND 120),
    CONSTRAINT "EmpresaCliente_cnpj_check" CHECK ("cnpj" ~ '^[0-9]{14}$')
);

-- CreateTable
CREATE TABLE "ModeloDocumentos" (
    "id" TEXT NOT NULL,
    "escritorioId" TEXT NOT NULL,
    "empresaClienteId" TEXT NOT NULL,

    CONSTRAINT "ModeloDocumentos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ItemModelo" (
    "id" TEXT NOT NULL,
    "escritorioId" TEXT NOT NULL,
    "modeloId" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "obrigatorio" BOOLEAN NOT NULL,
    "ordem" INTEGER NOT NULL,

    CONSTRAINT "ItemModelo_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ItemModelo_tipo_check" CHECK ("tipo" ~ '^[A-Z0-9_]{1,40}$'),
    CONSTRAINT "ItemModelo_ordem_check" CHECK ("ordem" >= 0)
);

-- CreateIndex: CNPJ unico por escritorio; par (id, escritorioId) e alvo das FKs compostas.
CREATE UNIQUE INDEX "EmpresaCliente_escritorioId_cnpj_key" ON "EmpresaCliente"("escritorioId", "cnpj");
CREATE UNIQUE INDEX "EmpresaCliente_id_escritorioId_key" ON "EmpresaCliente"("id", "escritorioId");
CREATE UNIQUE INDEX "ModeloDocumentos_empresaClienteId_key" ON "ModeloDocumentos"("empresaClienteId");
CREATE UNIQUE INDEX "ModeloDocumentos_id_escritorioId_key" ON "ModeloDocumentos"("id", "escritorioId");
CREATE UNIQUE INDEX "ItemModelo_modeloId_tipo_key" ON "ItemModelo"("modeloId", "tipo");

-- AddForeignKey: escritorio sempre existe.
ALTER TABLE "EmpresaCliente" ADD CONSTRAINT "EmpresaCliente_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ModeloDocumentos" ADD CONSTRAINT "ModeloDocumentos_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ItemModelo" ADD CONSTRAINT "ItemModelo_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey: FKs compostas com escritorioId. Modelo so aponta para empresa do MESMO escritorio,
-- e item so aponta para modelo do MESMO escritorio.
ALTER TABLE "ModeloDocumentos" ADD CONSTRAINT "ModeloDocumentos_empresaClienteId_escritorioId_fkey" FOREIGN KEY ("empresaClienteId", "escritorioId") REFERENCES "EmpresaCliente"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ItemModelo" ADD CONSTRAINT "ItemModelo_modeloId_escritorioId_fkey" FOREIGN KEY ("modeloId", "escritorioId") REFERENCES "ModeloDocumentos"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Privilegios do runtime (praxis_rh_app). REVOKE ALL antes do GRANT zera qualquer privilegio herdado.
-- Empresa e modelo: le e cria, nunca altera nem apaga pelo app. Item: le, cria e apaga (substituir
-- o modelo), e so muda obrigatorio e ordem.
REVOKE ALL ON "EmpresaCliente" FROM praxis_rh_app;
REVOKE ALL ON "ModeloDocumentos" FROM praxis_rh_app;
REVOKE ALL ON "ItemModelo" FROM praxis_rh_app;
GRANT SELECT, INSERT ON "EmpresaCliente" TO praxis_rh_app;
GRANT SELECT, INSERT ON "ModeloDocumentos" TO praxis_rh_app;
GRANT SELECT, INSERT, DELETE ON "ItemModelo" TO praxis_rh_app;
GRANT UPDATE ("obrigatorio", "ordem") ON "ItemModelo" TO praxis_rh_app;

-- RLS ENABLE + FORCE, como nas outras tabelas com escritorioId. NULLIF: sem contexto = zero linhas.
-- WITH CHECK: nao grava linha de outro escritorio.
ALTER TABLE "EmpresaCliente" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "EmpresaCliente" FORCE ROW LEVEL SECURITY;
ALTER TABLE "ModeloDocumentos" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ModeloDocumentos" FORCE ROW LEVEL SECURITY;
ALTER TABLE "ItemModelo" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ItemModelo" FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON "EmpresaCliente" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));

CREATE POLICY tenant_isolation ON "ModeloDocumentos" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));

CREATE POLICY tenant_isolation ON "ItemModelo" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));
