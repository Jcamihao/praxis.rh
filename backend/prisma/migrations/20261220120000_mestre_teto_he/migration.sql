-- Teto mensal de HE (campo separado da faixa de 50%, que segue em limiteHeMensalMinutos).
-- Nullable e sem default: mestre sem teto nao conta excedente.
ALTER TABLE "MestreFolha" ADD COLUMN "tetoHeMensalMinutos" INTEGER;

GRANT UPDATE ("tetoHeMensalMinutos") ON "MestreFolha" TO praxis_rh_app;
