-- Lembrete (lembretes, backend): tarefa curta com data, criada pela equipe do escritorio.
-- titulo e dado pessoal: cifrado pelo app (AAD aadDe('Lembrete', 'titulo', id, escritorioId)).
-- venceEm e dia civil (DATE). admissaoId e opcional: FK composta com escritorioId, como as demais filhas.
-- Lembrete nao tem modulo proprio: vale para qualquer escritorio.

-- CreateTable
CREATE TABLE "Lembrete" (
    "id" TEXT NOT NULL,
    "escritorioId" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "venceEm" DATE NOT NULL,
    "admissaoId" TEXT,
    "criadoPorId" TEXT NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "concluidoEm" TIMESTAMP(3),
    "concluidoPorId" TEXT,

    CONSTRAINT "Lembrete_pkey" PRIMARY KEY ("id")
);

-- CreateIndex: par (id, escritorioId) e alvo das FKs compostas; a lista le abertos por vencimento.
CREATE UNIQUE INDEX "Lembrete_id_escritorioId_key" ON "Lembrete"("id", "escritorioId");
CREATE INDEX "Lembrete_escritorioId_concluidoEm_venceEm_idx" ON "Lembrete"("escritorioId", "concluidoEm", "venceEm");

-- AddForeignKey: escritorio sempre existe.
ALTER TABLE "Lembrete" ADD CONSTRAINT "Lembrete_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey: admissao (opcional; MATCH SIMPLE, sem admissaoId nao confere) e usuarios do mesmo escritorio.
ALTER TABLE "Lembrete" ADD CONSTRAINT "Lembrete_admissaoId_escritorioId_fkey" FOREIGN KEY ("admissaoId", "escritorioId") REFERENCES "Admissao"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Lembrete" ADD CONSTRAINT "Lembrete_criadoPorId_escritorioId_fkey" FOREIGN KEY ("criadoPorId", "escritorioId") REFERENCES "Usuario"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Lembrete" ADD CONSTRAINT "Lembrete_concluidoPorId_escritorioId_fkey" FOREIGN KEY ("concluidoPorId", "escritorioId") REFERENCES "Usuario"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Privilegios minimos do runtime (praxis_rh_app). REVOKE ALL antes do GRANT zera qualquer heranca.
-- Le, cria, apaga (a regra de quem apaga e do service). Atualiza so titulo, venceEm, concluidoEm e
-- concluidoPorId: criadoPorId e criadoEm nunca mudam pelo app.
REVOKE ALL ON "Lembrete" FROM praxis_rh_app;
GRANT SELECT, INSERT, DELETE ON "Lembrete" TO praxis_rh_app;
GRANT UPDATE ("titulo", "venceEm", "concluidoEm", "concluidoPorId") ON "Lembrete" TO praxis_rh_app;

-- RLS ENABLE + FORCE. NULLIF: sem contexto = zero linhas. WITH CHECK: nao grava linha de outro escritorio.
ALTER TABLE "Lembrete" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Lembrete" FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON "Lembrete" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));
