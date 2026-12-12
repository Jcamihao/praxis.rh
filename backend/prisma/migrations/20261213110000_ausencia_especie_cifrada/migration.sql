-- LGPD: a especie do afastamento e dado de saude e passa a ser guardada cifrada (AAD proprio por coluna,
-- mesmo padrao da observacao). A cifra roda na aplicacao. A lista fechada sai do banco e fica no DTO/servico.
-- Sem UPDATE de limpeza: a tabela tem FORCE RLS, e o papel dono sem contexto nao enxerga linhas.
-- Linhas de DESENVOLVIMENTO com especie em texto claro precisam ser zeradas ou o banco recriado (nao ha producao).
ALTER TABLE "Ausencia" DROP CONSTRAINT "Ausencia_especie_check";
ALTER TABLE "Ausencia" ADD CONSTRAINT "Ausencia_especie_check"
  CHECK ("especie" IS NULL OR "tipo" = 'LICENCA');
