-- Métricas do piloto por empresa-conta (escritório). SÓ CONTAGENS E DATAS.
-- Não seleciona nome, CPF, e-mail, endereço, telefone, salário, resultado de ASO nem conteúdo de campo livre.
--
-- Uso (no host, com o contêiner ou o banco do piloto):
--   psql -v ON_ERROR_STOP=1 -v escritorio_id='<uuid da conta>' -f docs/piloto/consultas-metricas.sql
--
-- Como roda: como papel dono (praxis_rh_owner). A tabela tem FORCE ROW LEVEL SECURITY, então sem
-- contexto o resultado vem vazio, sem erro. O set_config abaixo abre a conta indicada, só nesta
-- transação (is_local = true), com a mesma variável que o TenantPrismaService usa
-- (backend/src/prisma/tenant-prisma.service.ts). Uma execução = uma conta.
-- As semanas usam o fuso de São Paulo.

SET TIME ZONE 'America/Sao_Paulo';
BEGIN;
SELECT set_config('app.current_escritorio_id', :'escritorio_id', true);

\echo '== 1. Foto da conta (agora)'
SELECT
  (SELECT count(*) FROM "EmpresaCliente")                                        AS empresas,
  (SELECT count(*) FROM "Usuario" WHERE ativo)                                   AS usuarios_ativos,
  (SELECT count(*) FROM "Usuario" WHERE NOT ativo AND "desativadoEm" IS NULL)    AS usuarios_pendentes,
  (SELECT count(*) FROM "Usuario" WHERE NOT ativo AND "desativadoEm" IS NOT NULL) AS usuarios_desativados,
  (SELECT count(*) FROM "Vinculo" WHERE "dataDesligamento" IS NULL)              AS vinculos_ativos,
  (SELECT count(*) FROM "Admissao" WHERE "completaEm" IS NULL)                   AS admissoes_em_andamento,
  (SELECT count(*) FROM "PendenciaRegra" WHERE "resolvidoEm" IS NULL)            AS pendencias_abertas,
  (SELECT "testeAte" FROM "Escritorio")                                          AS teste_ate;

\echo '== 2. Tempo até o primeiro valor (datas; a diferença para conta_criada é calculada no relatório)'
SELECT
  e."criadoEm"                                                                   AS conta_criada,
  (SELECT min("criadoEm") FROM "Admissao")                                       AS primeira_admissao,
  (SELECT min("criadoEm") FROM "MarcacaoPonto")                                  AS primeira_marcacao,
  (SELECT min("consolidadaEm") FROM "CompetenciaFolha")                          AS primeira_folha_consolidada,
  (SELECT min("criadoEm") FROM "Pessoa")                                         AS primeira_pessoa
FROM "Escritorio" e
WHERE e.id = :'escritorio_id';

\echo '== 3. Semanas (últimas 8, contagens por semana)'
WITH semanas AS (
  SELECT generate_series(
           date_trunc('week', now()) - interval '7 weeks',
           date_trunc('week', now()),
           interval '1 week') AS inicio
)
SELECT
  s.inicio::date AS semana,
  (SELECT count(DISTINCT se."usuarioId") FROM "Sessao" se
     WHERE se."criadoEm" >= s.inicio AND se."criadoEm" < s.inicio + interval '1 week')
    AS usuarios_com_sessao,
  (SELECT count(*) FROM "Admissao" a
     WHERE a."completaEm" >= s.inicio AND a."completaEm" < s.inicio + interval '1 week')
    AS admissoes_concluidas,
  (SELECT count(DISTINCT m."vinculoId") FROM "MarcacaoPonto" m
     WHERE m."criadoEm" >= s.inicio AND m."criadoEm" < s.inicio + interval '1 week')
    AS vinculos_com_marcacao,
  (SELECT count(*) FROM "CompetenciaFolha" c
     WHERE c."fechadaEm" >= s.inicio AND c."fechadaEm" < s.inicio + interval '1 week')
    AS competencias_fechadas,
  (SELECT count(*) FROM "PendenciaRegra" p
     WHERE p."resolvidoEm" >= s.inicio AND p."resolvidoEm" < s.inicio + interval '1 week')
    AS pendencias_resolvidas,
  (SELECT count(*) FROM "Lembrete" l
     WHERE l."concluidoEm" >= s.inicio AND l."concluidoEm" < s.inicio + interval '1 week')
    AS lembretes_concluidos
FROM semanas s
ORDER BY s.inicio;

COMMIT;
