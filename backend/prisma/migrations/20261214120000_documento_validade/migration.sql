-- Validade do documento enviado (item 13 dos conectores). Coluna nullable: documento sem validade segue valido.
-- Dia civil (DATE). A regra de envio e o limite de 20 anos ficam na API (src/documentos/validade.ts).

-- AlterTable
ALTER TABLE "DocumentoEnviado" ADD COLUMN "validade" DATE;

-- Privilegio do runtime: UPDATE so nesta coluna. Os demais grants de DocumentoEnviado nao mudam.
GRANT UPDATE ("validade") ON "DocumentoEnviado" TO praxis_rh_app;

-- Lista e contagem de vencimento: so linhas com validade, por escritorio.
CREATE INDEX "DocumentoEnviado_validade_parcial_idx" ON "DocumentoEnviado" ("escritorioId", "validade") WHERE "validade" IS NOT NULL;
