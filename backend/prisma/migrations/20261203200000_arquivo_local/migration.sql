-- Armazenamento no MinIO (tarefa 2 do R3): Arquivo passa a dizer ONDE estao os bytes.
-- local = POSTGRES: os bytes cifrados estao em conteudoCifrado (linhas antigas ficam legiveis sem
-- recifrar, porque o default e POSTGRES). local = MINIO: conteudoCifrado fica NULL e o objeto
-- esta no bucket. Os CHECKs impedem linha que diga um lugar e guarde o conteudo em outro.

-- AlterTable
ALTER TABLE "Arquivo" ALTER COLUMN "conteudoCifrado" DROP NOT NULL,
ADD COLUMN "local" TEXT NOT NULL DEFAULT 'POSTGRES';

-- CHECK de valores aceitos.
ALTER TABLE "Arquivo" ADD CONSTRAINT "Arquivo_local_check" CHECK ("local" IN ('POSTGRES', 'MINIO'));

-- CHECK de coerencia: POSTGRES exige conteudo, MINIO exige conteudo NULL.
ALTER TABLE "Arquivo" ADD CONSTRAINT "Arquivo_conteudo_local_check" CHECK (
  ("local" = 'POSTGRES' AND "conteudoCifrado" IS NOT NULL)
  OR ("local" = 'MINIO' AND "conteudoCifrado" IS NULL)
);

-- Privilegios minimos do runtime: continuam SELECT, INSERT e DELETE; NADA de UPDATE nem de coluna
-- nova. REVOKE ALL antes do GRANT zera o que vier herdado (mesmo padrao da migration original).
REVOKE ALL ON "Arquivo" FROM praxis_rh_app;
GRANT SELECT, INSERT, DELETE ON "Arquivo" TO praxis_rh_app;
