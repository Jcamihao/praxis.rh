-- Origem de cada verba do holerite. Aditiva: linhas antigas ficam NULL (lidas como lista vazia).
-- Sem GRANT novo: o papel app ja tem SELECT, INSERT e DELETE na tabela inteira.
ALTER TABLE "FolhaVerba" ADD COLUMN "origens" JSONB;
