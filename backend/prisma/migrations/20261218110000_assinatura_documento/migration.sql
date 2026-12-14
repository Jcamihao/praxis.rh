-- Assinatura eletronica simples de ASO e PGR (Lei 14.063/2020, art. 4, I). Append-only: o grant
-- nao da UPDATE nem DELETE. O alvo e polimorfico (ASO ou PGR): sem FK, o service confere o escritorio.

CREATE TABLE "AssinaturaDocumento" (
    "id" TEXT NOT NULL,
    "escritorioId" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "alvoId" TEXT NOT NULL,
    "hashConteudo" TEXT NOT NULL,
    "selo" TEXT NOT NULL,
    "assinadoPorId" TEXT NOT NULL,
    "assinadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AssinaturaDocumento_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "AssinaturaDocumento_tipo_check" CHECK ("tipo" IN ('ASO', 'PGR')),
    CONSTRAINT "AssinaturaDocumento_hash_check" CHECK ("hashConteudo" ~ '^[0-9a-f]{64}$'),
    CONSTRAINT "AssinaturaDocumento_selo_check" CHECK ("selo" ~ '^v1\.k[0-9]+\.[0-9a-f]{64}$')
);

CREATE UNIQUE INDEX "AssinaturaDocumento_escritorioId_tipo_alvoId_hashConteu_key"
  ON "AssinaturaDocumento"("escritorioId", "tipo", "alvoId", "hashConteudo");
CREATE INDEX "AssinaturaDocumento_escritorioId_tipo_alvoId_assinadoEm_idx"
  ON "AssinaturaDocumento"("escritorioId", "tipo", "alvoId", "assinadoEm");

ALTER TABLE "AssinaturaDocumento" ADD CONSTRAINT "AssinaturaDocumento_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AssinaturaDocumento" ADD CONSTRAINT "AssinaturaDocumento_assinadoPorId_escritorioId_fkey" FOREIGN KEY ("assinadoPorId", "escritorioId") REFERENCES "Usuario"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;

REVOKE ALL ON "AssinaturaDocumento" FROM praxis_rh_app;
GRANT SELECT, INSERT ON "AssinaturaDocumento" TO praxis_rh_app;

ALTER TABLE "AssinaturaDocumento" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AssinaturaDocumento" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "AssinaturaDocumento" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));
