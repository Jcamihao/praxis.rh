-- Pendencia sugerida por regra (item 18 dos conectores). Gerada sob demanda ao listar, idempotente pela chave.
-- titulo cifrado pelo app (AAD aadDe('PendenciaRegra', 'titulo', id, escritorioId)): cita nome de pessoa.
-- Sem CHECK de tamanho no titulo: o valor gravado e o cifrado. O limite de 120 e da API (regras-pendencia.ts).
-- origem: so DOCUMENTO_VENCENDO por enquanto (nova origem = nova entrada aqui + fonte nova).

-- CreateTable
CREATE TABLE "PendenciaRegra" (
    "id" TEXT NOT NULL,
    "escritorioId" TEXT NOT NULL,
    "origem" TEXT NOT NULL,
    "chave" TEXT NOT NULL,
    "empresaClienteId" TEXT,
    "pessoaId" TEXT,
    "vinculoId" TEXT,
    "titulo" TEXT NOT NULL,
    "venceEm" DATE NOT NULL,
    "estado" TEXT NOT NULL,
    "lembreteId" TEXT,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decididoPorId" TEXT,
    "decididoEm" TIMESTAMP(3),
    "resolvidoEm" TIMESTAMP(3),

    CONSTRAINT "PendenciaRegra_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PendenciaRegra_origem_check" CHECK ("origem" IN ('DOCUMENTO_VENCENDO')),
    CONSTRAINT "PendenciaRegra_estado_check" CHECK ("estado" IN ('SUGERIDA', 'ACEITA', 'DISPENSADA', 'RESOLVIDA')),
    CONSTRAINT "PendenciaRegra_aceita_check" CHECK ("estado" <> 'ACEITA' OR ("lembreteId" IS NOT NULL AND "decididoPorId" IS NOT NULL AND "decididoEm" IS NOT NULL)),
    CONSTRAINT "PendenciaRegra_dispensada_check" CHECK ("estado" <> 'DISPENSADA' OR ("decididoPorId" IS NOT NULL AND "decididoEm" IS NOT NULL)),
    CONSTRAINT "PendenciaRegra_resolvida_check" CHECK ("estado" <> 'RESOLVIDA' OR "resolvidoEm" IS NOT NULL),
    CONSTRAINT "PendenciaRegra_chave_check" CHECK ("chave" <> ''),
    CONSTRAINT "PendenciaRegra_sugerida_check" CHECK ("estado" <> 'SUGERIDA' OR ("lembreteId" IS NULL AND "decididoPorId" IS NULL AND "decididoEm" IS NULL AND "resolvidoEm" IS NULL))
);

-- CreateIndex: uma pendencia por chave natural em cada escritorio (alvo do ON CONFLICT DO NOTHING).
CREATE UNIQUE INDEX "PendenciaRegra_escritorioId_origem_chave_key" ON "PendenciaRegra"("escritorioId", "origem", "chave");
CREATE UNIQUE INDEX "PendenciaRegra_id_escritorioId_key" ON "PendenciaRegra"("id", "escritorioId");
CREATE INDEX "PendenciaRegra_escritorioId_estado_venceEm_idx" ON "PendenciaRegra"("escritorioId", "estado", "venceEm");

-- AddForeignKey: escritorio sempre existe.
ALTER TABLE "PendenciaRegra" ADD CONSTRAINT "PendenciaRegra_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey: empresa, pessoa, vinculo e lembrete (opcionais) do mesmo escritorio.
ALTER TABLE "PendenciaRegra" ADD CONSTRAINT "PendenciaRegra_empresaClienteId_escritorioId_fkey" FOREIGN KEY ("empresaClienteId", "escritorioId") REFERENCES "EmpresaCliente"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PendenciaRegra" ADD CONSTRAINT "PendenciaRegra_pessoaId_escritorioId_fkey" FOREIGN KEY ("pessoaId", "escritorioId") REFERENCES "Pessoa"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PendenciaRegra" ADD CONSTRAINT "PendenciaRegra_vinculoId_escritorioId_fkey" FOREIGN KEY ("vinculoId", "escritorioId") REFERENCES "Vinculo"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PendenciaRegra" ADD CONSTRAINT "PendenciaRegra_lembreteId_escritorioId_fkey" FOREIGN KEY ("lembreteId", "escritorioId") REFERENCES "Lembrete"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey: quem decidiu, do mesmo escritorio.
ALTER TABLE "PendenciaRegra" ADD CONSTRAINT "PendenciaRegra_decididoPorId_escritorioId_fkey" FOREIGN KEY ("decididoPorId", "escritorioId") REFERENCES "Usuario"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Privilegios minimos do runtime (praxis_rh_app). Le e cria; nunca apaga. Atualiza so a decisao e a resolucao:
-- origem, chave, titulo, venceEm e a referencia da pendencia nunca mudam pelo app.
REVOKE ALL ON "PendenciaRegra" FROM praxis_rh_app;
GRANT SELECT, INSERT ON "PendenciaRegra" TO praxis_rh_app;
GRANT UPDATE ("estado", "lembreteId", "decididoPorId", "decididoEm", "resolvidoEm") ON "PendenciaRegra" TO praxis_rh_app;

-- RLS ENABLE + FORCE + tenant_isolation (padrao do repo).
ALTER TABLE "PendenciaRegra" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PendenciaRegra" FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON "PendenciaRegra" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));
