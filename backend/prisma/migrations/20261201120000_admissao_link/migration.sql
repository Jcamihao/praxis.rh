-- Admissao, documentos enviados e link do candidato (R1, Task 4). Tudo carrega escritorioId e tem RLS.
-- Estado da admissao e do documento: CHECK na coluna; a regra (calcularStatus) fica no app.
-- O hash do link e o unico dado do token no banco. A policy link_por_hash (rota publica) vem na Task 5.

-- CreateTable
CREATE TABLE "Admissao" (
    "id" TEXT NOT NULL,
    "escritorioId" TEXT NOT NULL,
    "empresaClienteId" TEXT NOT NULL,
    "pessoaId" TEXT NOT NULL,
    "cargo" TEXT NOT NULL,
    "dataInicio" DATE NOT NULL,
    "status" TEXT NOT NULL,
    "criadoPorId" TEXT NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Admissao_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Admissao_cargo_check" CHECK (char_length("cargo") BETWEEN 1 AND 80),
    CONSTRAINT "Admissao_status_check" CHECK ("status" IN ('AGUARDANDO_CANDIDATO', 'EM_CONFERENCIA', 'COMPLETA', 'CANCELADA'))
);

-- CreateTable
CREATE TABLE "DocumentoEnviado" (
    "id" TEXT NOT NULL,
    "escritorioId" TEXT NOT NULL,
    "admissaoId" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "obrigatorio" BOOLEAN NOT NULL,
    "status" TEXT NOT NULL,
    "mime" TEXT,
    "tamanho" INTEGER,
    "arquivoId" TEXT,
    "enviadoEm" TIMESTAMP(3),
    "conferidoPor" TEXT,
    "conferidoEm" TIMESTAMP(3),

    CONSTRAINT "DocumentoEnviado_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "DocumentoEnviado_tipo_check" CHECK ("tipo" ~ '^[A-Z0-9_]{1,40}$'),
    CONSTRAINT "DocumentoEnviado_status_check" CHECK ("status" IN ('PENDENTE', 'ENVIADO', 'APROVADO', 'ILEGIVEL')),
    CONSTRAINT "DocumentoEnviado_mime_check" CHECK ("mime" IS NULL OR "mime" IN ('application/pdf', 'image/jpeg', 'image/png')),
    CONSTRAINT "DocumentoEnviado_tamanho_check" CHECK ("tamanho" IS NULL OR "tamanho" BETWEEN 1 AND 5242880)
);

-- CreateTable
CREATE TABLE "LinkCandidato" (
    "id" TEXT NOT NULL,
    "escritorioId" TEXT NOT NULL,
    "admissaoId" TEXT NOT NULL,
    "hashToken" TEXT NOT NULL,
    "expiraEm" TIMESTAMP(3) NOT NULL,
    "revogadoEm" TIMESTAMP(3),
    "usadoEm" TIMESTAMP(3),
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LinkCandidato_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "LinkCandidato_hashToken_check" CHECK ("hashToken" ~ '^[0-9a-f]{64}$')
);

-- CreateIndex: um documento por tipo em cada admissao; par (id, escritorioId) e alvo das FKs compostas.
CREATE UNIQUE INDEX "Admissao_id_escritorioId_key" ON "Admissao"("id", "escritorioId");
CREATE INDEX "Admissao_escritorioId_criadoEm_idx" ON "Admissao"("escritorioId", "criadoEm");
CREATE UNIQUE INDEX "DocumentoEnviado_id_escritorioId_key" ON "DocumentoEnviado"("id", "escritorioId");
CREATE UNIQUE INDEX "DocumentoEnviado_admissaoId_tipo_key" ON "DocumentoEnviado"("admissaoId", "tipo");
CREATE UNIQUE INDEX "LinkCandidato_id_escritorioId_key" ON "LinkCandidato"("id", "escritorioId");
CREATE UNIQUE INDEX "LinkCandidato_hashToken_key" ON "LinkCandidato"("hashToken");
CREATE INDEX "LinkCandidato_admissaoId_idx" ON "LinkCandidato"("admissaoId");

-- CreateIndex: alvo da FK composta de DocumentoEnviado.arquivoId (o arquivo tem de ser do mesmo escritorio).
CREATE UNIQUE INDEX "Arquivo_id_escritorioId_key" ON "Arquivo"("id", "escritorioId");

-- AddForeignKey: escritorio sempre existe.
ALTER TABLE "Admissao" ADD CONSTRAINT "Admissao_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DocumentoEnviado" ADD CONSTRAINT "DocumentoEnviado_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LinkCandidato" ADD CONSTRAINT "LinkCandidato_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey: FKs compostas com escritorioId. Cada linha so aponta para linha do MESMO escritorio.
-- Com MATCH SIMPLE (padrao), arquivoId e conferidoPor nulos nao sao conferidos.
ALTER TABLE "Admissao" ADD CONSTRAINT "Admissao_empresaClienteId_escritorioId_fkey" FOREIGN KEY ("empresaClienteId", "escritorioId") REFERENCES "EmpresaCliente"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Admissao" ADD CONSTRAINT "Admissao_pessoaId_escritorioId_fkey" FOREIGN KEY ("pessoaId", "escritorioId") REFERENCES "Pessoa"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Admissao" ADD CONSTRAINT "Admissao_criadoPorId_escritorioId_fkey" FOREIGN KEY ("criadoPorId", "escritorioId") REFERENCES "Usuario"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DocumentoEnviado" ADD CONSTRAINT "DocumentoEnviado_admissaoId_escritorioId_fkey" FOREIGN KEY ("admissaoId", "escritorioId") REFERENCES "Admissao"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DocumentoEnviado" ADD CONSTRAINT "DocumentoEnviado_arquivoId_escritorioId_fkey" FOREIGN KEY ("arquivoId", "escritorioId") REFERENCES "Arquivo"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DocumentoEnviado" ADD CONSTRAINT "DocumentoEnviado_conferidoPor_escritorioId_fkey" FOREIGN KEY ("conferidoPor", "escritorioId") REFERENCES "Usuario"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LinkCandidato" ADD CONSTRAINT "LinkCandidato_admissaoId_escritorioId_fkey" FOREIGN KEY ("admissaoId", "escritorioId") REFERENCES "Admissao"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Privilegios do runtime (praxis_rh_app). REVOKE ALL antes do GRANT zera qualquer privilegio herdado.
-- Admissao: le, cria e muda so o status (o lock FOR NO KEY UPDATE exige UPDATE em alguma coluna). Sem DELETE.
-- DocumentoEnviado: le, cria e muda so o envio e a conferencia. Sem DELETE.
-- LinkCandidato: le, cria e revoga/usa. O hash e a validade nunca mudam. Sem DELETE.
REVOKE ALL ON "Admissao" FROM praxis_rh_app;
REVOKE ALL ON "DocumentoEnviado" FROM praxis_rh_app;
REVOKE ALL ON "LinkCandidato" FROM praxis_rh_app;
GRANT SELECT, INSERT ON "Admissao" TO praxis_rh_app;
GRANT UPDATE ("status") ON "Admissao" TO praxis_rh_app;
GRANT SELECT, INSERT ON "DocumentoEnviado" TO praxis_rh_app;
GRANT UPDATE ("status", "mime", "tamanho", "arquivoId", "enviadoEm", "conferidoPor", "conferidoEm") ON "DocumentoEnviado" TO praxis_rh_app;
GRANT SELECT, INSERT ON "LinkCandidato" TO praxis_rh_app;
GRANT UPDATE ("revogadoEm", "usadoEm") ON "LinkCandidato" TO praxis_rh_app;

-- RLS ENABLE + FORCE, como nas outras tabelas com escritorioId. NULLIF: sem contexto = zero linhas.
-- WITH CHECK: nao grava linha de outro escritorio.
ALTER TABLE "Admissao" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Admissao" FORCE ROW LEVEL SECURITY;
ALTER TABLE "DocumentoEnviado" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "DocumentoEnviado" FORCE ROW LEVEL SECURITY;
ALTER TABLE "LinkCandidato" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "LinkCandidato" FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON "Admissao" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));

CREATE POLICY tenant_isolation ON "DocumentoEnviado" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));

CREATE POLICY tenant_isolation ON "LinkCandidato" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));
