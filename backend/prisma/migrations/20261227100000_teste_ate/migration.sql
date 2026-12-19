-- Teste de 14 dias (fatia 5). testeAte nulo = sem teste: contas existentes e pagas nunca bloqueiam.
-- testeAvisadoEm = dedupe do aviso diario ao ADMIN (escritorio:testes-vencidos). Zerado ao definir teste novo.
-- O papel praxis_rh_app segue SEM UPDATE em Escritorio: so o terminal (praxis_rh_owner) altera os dois campos.
ALTER TABLE "Escritorio" ADD COLUMN "testeAte" TIMESTAMPTZ NULL, ADD COLUMN "testeAvisadoEm" TIMESTAMPTZ NULL;

-- Lookup do job diario: so SELECT, so com app.job_testes_vencidos = 'on', so contas vencidas ainda
-- nao avisadas. Mesmo padrao de login_lookup (Usuario). Permissiva: soma-se a tenant_isolation.
-- Sem BYPASSRLS e sem SECURITY DEFINER.
CREATE POLICY teste_vencido_lookup ON "Escritorio" FOR SELECT
  USING (NULLIF(current_setting('app.job_testes_vencidos', true), '') = 'on'
    AND "testeAte" IS NOT NULL AND "testeAte" <= now() AND "testeAvisadoEm" IS NULL);
