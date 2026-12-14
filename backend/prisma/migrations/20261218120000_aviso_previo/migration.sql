-- Aviso previo como objeto (item 8a dos conectores). No maximo um por vinculo, gravado na MESMA
-- transacao do desligamento. Sem dado sensivel (so tipo e datas). O runtime pode apagar: reabrir o
-- vinculo (remover o desligamento) remove o aviso, e trocar o aviso e apagar e inserir; os dois
-- ficam na auditoria (CRIOU, ALTEROU, EXCLUIU).

CREATE TABLE "AvisoPrevio" (
    "id" TEXT NOT NULL,
    "escritorioId" TEXT NOT NULL,
    "vinculoId" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "inicio" DATE NOT NULL,
    "fim" DATE NOT NULL,
    "reducao" TEXT NOT NULL,
    "criadoPorId" TEXT NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AvisoPrevio_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "AvisoPrevio_tipo_check" CHECK ("tipo" IN ('TRABALHADO', 'INDENIZADO')),
    CONSTRAINT "AvisoPrevio_reducao_check" CHECK ("reducao" IN ('NENHUMA', 'DUAS_HORAS_POR_DIA', 'SETE_DIAS_CORRIDOS')),
    CONSTRAINT "AvisoPrevio_periodo_check" CHECK ("fim" >= "inicio"),
    CONSTRAINT "AvisoPrevio_reducao_so_trabalhado_check" CHECK ("tipo" = 'TRABALHADO' OR "reducao" = 'NENHUMA')
);

CREATE UNIQUE INDEX "AvisoPrevio_id_escritorioId_key" ON "AvisoPrevio"("id", "escritorioId");
CREATE UNIQUE INDEX "AvisoPrevio_vinculoId_escritorioId_key" ON "AvisoPrevio"("vinculoId", "escritorioId");

ALTER TABLE "AvisoPrevio" ADD CONSTRAINT "AvisoPrevio_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AvisoPrevio" ADD CONSTRAINT "AvisoPrevio_vinculoId_escritorioId_fkey" FOREIGN KEY ("vinculoId", "escritorioId") REFERENCES "Vinculo"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AvisoPrevio" ADD CONSTRAINT "AvisoPrevio_criadoPorId_escritorioId_fkey" FOREIGN KEY ("criadoPorId", "escritorioId") REFERENCES "Usuario"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;

REVOKE ALL ON "AvisoPrevio" FROM praxis_rh_app;
GRANT SELECT, INSERT, DELETE ON "AvisoPrevio" TO praxis_rh_app;

ALTER TABLE "AvisoPrevio" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AvisoPrevio" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "AvisoPrevio" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));
