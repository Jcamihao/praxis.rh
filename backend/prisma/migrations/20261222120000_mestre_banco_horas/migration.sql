-- Banco de horas do mestre. Desligado (false): HE excedentes seguem pagas; ligado: saldo devido abate HE do mes.
ALTER TABLE "MestreFolha" ADD COLUMN "usaBancoDeHoras" BOOLEAN NOT NULL DEFAULT false;

GRANT UPDATE ("usaBancoDeHoras") ON "MestreFolha" TO praxis_rh_app;
