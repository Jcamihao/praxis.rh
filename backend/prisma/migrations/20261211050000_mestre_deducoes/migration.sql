-- Valores cifrados pela aplicação com AAD da coluna e do registro de MestreFolha.
-- A tabela mantém a política tenant_isolation com ENABLE e FORCE RLS.
ALTER TABLE "MestreFolha"
    ADD COLUMN "vtValorCentavos" TEXT,
    ADD COLUMN "beneficioValorCentavos" TEXT;

GRANT UPDATE ("vtValorCentavos", "beneficioValorCentavos")
    ON "MestreFolha" TO praxis_rh_app;
