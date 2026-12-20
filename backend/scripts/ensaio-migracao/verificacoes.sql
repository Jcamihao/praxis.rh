-- Asserts de pos-migracao do ensaio. Cada SELECT devolve OK:<nome> ou FALHA:<nome>.
-- Roda como superuser depois das migrations do HEAD (ver ensaio-migracao.sh).

SELECT CASE WHEN count(*) = 0 THEN 'OK:migrations_finalizadas' ELSE 'FALHA:migrations_finalizadas' END
FROM "_prisma_migrations" WHERE "finished_at" IS NULL OR "rolled_back_at" IS NOT NULL;

SELECT CASE WHEN EXISTS (SELECT 1 FROM "Checklist" WHERE "evento" = 'ADMISSAO')
  AND NOT EXISTS (SELECT 1 FROM "Checklist" WHERE "evento" = 'ADMISSAO' AND ("admissaoId" IS NULL OR "admissaoId" <> "eventoId"))
  THEN 'OK:checklist_admissao_preenchida' ELSE 'FALHA:checklist_admissao_preenchida' END;

SELECT CASE WHEN NOT EXISTS (SELECT 1 FROM "Checklist" WHERE NOT (
  ("evento" = 'ADMISSAO' AND "admissaoId" IS NOT NULL AND "vinculoId" IS NULL)
  OR ("evento" = 'DESLIGAMENTO' AND "vinculoId" IS NOT NULL AND "admissaoId" IS NULL)))
  THEN 'OK:checklist_coluna_tipada' ELSE 'FALHA:checklist_coluna_tipada' END;

SELECT CASE WHEN EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Checklist_evento_coluna_check')
  THEN 'OK:checklist_evento_coluna_check' ELSE 'FALHA:checklist_evento_coluna_check' END;

SELECT CASE WHEN pg_get_constraintdef(oid) LIKE '%DESLIGAMENTO_PRAZO%'
  THEN 'OK:pendencia_origem_nova' ELSE 'FALHA:pendencia_origem_nova' END
FROM pg_constraint WHERE conname = 'PendenciaRegra_origem_check';

SELECT CASE WHEN count(*) = 7 THEN 'OK:colunas_novas' ELSE 'FALHA:colunas_novas' END
FROM information_schema.columns WHERE table_schema = 'public' AND (table_name, column_name) IN (
  ('Checklist', 'admissaoId'), ('Checklist', 'vinculoId'), ('MestreFolha', 'tetoHeMensalMinutos'),
  ('MestreFolha', 'usaBancoDeHoras'), ('FolhaVerba', 'origens'), ('Usuario', 'desativadoEm'), ('Escritorio', 'testeAte'));

SELECT CASE WHEN count(*) = 7 THEN 'OK:tabelas_novas' ELSE 'FALHA:tabelas_novas' END
FROM pg_tables WHERE schemaname = 'public' AND tablename IN ('DesligamentoProcesso', 'AjusteTardio',
  'ConfigPontoExcecao', 'ObrigacaoCalendario', 'IndicadorMes', 'ConviteUsuario', 'UsuarioModulo');

SELECT CASE WHEN count(*) = 59 AND bool_and(relforcerowsecurity)
  THEN 'OK:force_rls_ligado' ELSE 'FALHA:force_rls_ligado' END
FROM pg_class WHERE relkind = 'r' AND relname IN ('AdiantamentoFolha', 'Admissao', 'Afastamento', 'AfastamentoProrrogacao', 'AjusteBancoHoras', 'AjusteTardio', 'Arquivo', 'Aso', 'AssinaturaDocumento', 'Auditoria', 'Ausencia', 'AvisoPrevio', 'Cat', 'Checklist', 'ChecklistParametro', 'ChecklistPasso', 'CompetenciaFolha', 'ConfigLembreteAdmissao', 'ConfigPontoExcecao', 'ConsolidacaoVinculo', 'ConvencaoFolha', 'ConviteUsuario', 'DependenteFolha', 'DesligamentoExcecao', 'DesligamentoProcesso', 'DiaNaoUtil', 'DocumentoEnviado', 'EmpresaCliente', 'Escritorio', 'EventoDecimoTerceiro', 'FaixaTabela', 'FolhaCandidato', 'FolhaLinha', 'FolhaVerba', 'IndicadorMes', 'ItemModelo', 'JornadaVinculo', 'Lembrete', 'LembreteAdmissaoEnviado', 'LembretePonto', 'LinkCandidato', 'MarcacaoPonto', 'MensagemEmail', 'MestreFolha', 'ModeloDocumentos', 'ModuloEscritorio', 'ObrigacaoCalendario', 'PendenciaRegra', 'PeriodicidadeOverride', 'Pessoa', 'PgrResumo', 'RescisaoCalculo', 'SalarioVigencia', 'Sessao', 'TabelaLegal', 'Usuario', 'UsuarioModulo', 'Vinculo', 'VinculoAlteracao');

-- DescontoFolha (semente-pos.sql): linhas validas entraram com as FKs ligadas; CHECKs, FK composta,
-- FORCE RLS e grants do papel app conferidos.
SELECT CASE WHEN count(*) = 3 THEN 'OK:desconto_folha_semeado' ELSE 'FALHA:desconto_folha_semeado' END
FROM "DescontoFolha";

SELECT CASE WHEN relrowsecurity AND relforcerowsecurity THEN 'OK:desconto_folha_force_rls' ELSE 'FALHA:desconto_folha_force_rls' END
FROM pg_class WHERE relkind = 'r' AND relname = 'DescontoFolha';

SELECT CASE WHEN has_table_privilege('praxis_rh_app', '"DescontoFolha"', 'SELECT')
  AND has_table_privilege('praxis_rh_app', '"DescontoFolha"', 'INSERT')
  AND NOT has_table_privilege('praxis_rh_app', '"DescontoFolha"', 'DELETE')
  AND NOT has_table_privilege('praxis_rh_app', '"DescontoFolha"', 'UPDATE')
  AND has_column_privilege('praxis_rh_app', '"DescontoFolha"', 'situacao', 'UPDATE')
  AND has_column_privilege('praxis_rh_app', '"DescontoFolha"', 'aprovadoPorId', 'UPDATE')
  AND has_column_privilege('praxis_rh_app', '"DescontoFolha"', 'aprovadoEm', 'UPDATE')
  AND NOT has_column_privilege('praxis_rh_app', '"DescontoFolha"', 'valorCentavos', 'UPDATE')
  AND NOT has_column_privilege('praxis_rh_app', '"DescontoFolha"', 'descricao', 'UPDATE')
  AND NOT has_column_privilege('praxis_rh_app', '"DescontoFolha"', 'autorizacaoRef', 'UPDATE')
  THEN 'OK:desconto_folha_grants_minimos' ELSE 'FALHA:desconto_folha_grants_minimos' END;

CREATE TEMP TABLE _desconto_rejeitado (resultado text);

DO $$
DECLARE
  base text := '''11111111-1111-4111-8111-111111111111'', ''33333333-3333-4333-8333-333333333333'', ''77777777-7777-4777-8777-777777777777'', ''66666666-6666-4666-8666-666666666666''';
  cabecalho text := 'INSERT INTO "DescontoFolha" ("id", "escritorioId", "empresaClienteId", "competenciaId", "vinculoId", "tipo", "valorCentavos", "descricao", "autorizacaoEm", "autorizacaoRef", "propostoPorId") VALUES (';
  usuario text := '''22222222-2222-4222-8222-222222222222''';
BEGIN
  BEGIN
    EXECUTE cabecalho || quote_literal(gen_random_uuid()) || ', ' || base || ', ''UNIFORME'', 0, NULL, ''2026-11-10'', ''x'', ' || usuario || ')';
    INSERT INTO _desconto_rejeitado VALUES ('FALHA:desconto_valor_zero_rejeitado');
  EXCEPTION WHEN check_violation THEN INSERT INTO _desconto_rejeitado VALUES ('OK:desconto_valor_zero_rejeitado');
  END;
  BEGIN
    EXECUTE cabecalho || quote_literal(gen_random_uuid()) || ', ' || base || ', ''OUTROS'', 100, NULL, ''2026-11-10'', ''x'', ' || usuario || ')';
    INSERT INTO _desconto_rejeitado VALUES ('FALHA:desconto_outros_sem_descricao_rejeitado');
  EXCEPTION WHEN check_violation THEN INSERT INTO _desconto_rejeitado VALUES ('OK:desconto_outros_sem_descricao_rejeitado');
  END;
  BEGIN
    EXECUTE cabecalho || quote_literal(gen_random_uuid()) || ', ' || base || ', ''PIX'', 100, NULL, ''2026-11-10'', ''x'', ' || usuario || ')';
    INSERT INTO _desconto_rejeitado VALUES ('FALHA:desconto_tipo_invalido_rejeitado');
  EXCEPTION WHEN check_violation THEN INSERT INTO _desconto_rejeitado VALUES ('OK:desconto_tipo_invalido_rejeitado');
  END;
  BEGIN
    EXECUTE cabecalho || quote_literal(gen_random_uuid()) || ', ''11111111-1111-4111-8111-111111111111'', ''33333333-3333-4333-8333-333333333333'', ' || quote_literal(gen_random_uuid()) || ', ''66666666-6666-4666-8666-666666666666'', ''UNIFORME'', 100, NULL, ''2026-11-10'', ''x'', ' || usuario || ')';
    INSERT INTO _desconto_rejeitado VALUES ('FALHA:desconto_competencia_alheia_rejeitada');
  EXCEPTION WHEN foreign_key_violation THEN INSERT INTO _desconto_rejeitado VALUES ('OK:desconto_competencia_alheia_rejeitada');
  END;
END $$;

SELECT resultado FROM _desconto_rejeitado ORDER BY resultado DESC;

-- Cobranca (migration 20261229100000_cobranca): semente pos-HEAD com FKs ligadas, FORCE RLS e grants minimos.
SELECT CASE WHEN (SELECT count(*) FROM "Assinatura") = 1 AND (SELECT count(*) FROM "Fatura") = 1
  AND (SELECT count(*) FROM "EventoPagamento") = 1
  THEN 'OK:cobranca_semeada' ELSE 'FALHA:cobranca_semeada' END;

SELECT CASE WHEN count(*) = 3 AND bool_and(relrowsecurity AND relforcerowsecurity)
  THEN 'OK:cobranca_force_rls' ELSE 'FALHA:cobranca_force_rls' END
FROM pg_class WHERE relkind = 'r' AND relname IN ('Assinatura', 'Fatura', 'EventoPagamento');

SELECT CASE WHEN has_table_privilege('praxis_rh_app', '"Assinatura"', 'SELECT')
  AND NOT has_table_privilege('praxis_rh_app', '"Assinatura"', 'INSERT')
  AND NOT has_table_privilege('praxis_rh_app', '"Assinatura"', 'UPDATE')
  AND NOT has_table_privilege('praxis_rh_app', '"Assinatura"', 'DELETE')
  AND has_table_privilege('praxis_rh_app', '"Fatura"', 'SELECT')
  AND NOT has_table_privilege('praxis_rh_app', '"Fatura"', 'INSERT')
  AND NOT has_table_privilege('praxis_rh_app', '"Fatura"', 'DELETE')
  AND NOT has_table_privilege('praxis_rh_app', '"Fatura"', 'UPDATE')
  AND has_column_privilege('praxis_rh_app', '"Fatura"', 'situacao', 'UPDATE')
  AND has_column_privilege('praxis_rh_app', '"Fatura"', 'pagaEm', 'UPDATE')
  AND NOT has_column_privilege('praxis_rh_app', '"Fatura"', 'valorCentavos', 'UPDATE')
  AND has_table_privilege('praxis_rh_app', '"EventoPagamento"', 'INSERT')
  AND has_table_privilege('praxis_rh_app', '"EventoPagamento"', 'SELECT')
  AND NOT has_table_privilege('praxis_rh_app', '"EventoPagamento"', 'DELETE')
  AND NOT has_table_privilege('praxis_rh_app', '"EventoPagamento"', 'UPDATE')
  AND has_column_privilege('praxis_rh_app', '"EventoPagamento"', 'processadoEm', 'UPDATE')
  AND NOT has_column_privilege('praxis_rh_app', '"EventoPagamento"', 'corpoHash', 'UPDATE')
  THEN 'OK:cobranca_grants_minimos' ELSE 'FALHA:cobranca_grants_minimos' END;

SELECT CASE WHEN (SELECT count(*) FROM pg_policies WHERE tablename = 'Fatura'
    AND policyname IN ('tenant_isolation', 'contexto_pagamento_leitura', 'contexto_pagamento_baixa')) = 3
  AND (SELECT count(*) FROM pg_policies WHERE tablename = 'EventoPagamento' AND policyname = 'contexto_pagamento') = 1
  THEN 'OK:cobranca_policies' ELSE 'FALHA:cobranca_policies' END;

SELECT CASE WHEN EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Fatura_paga_check')
  AND EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Fatura_valor_check')
  THEN 'OK:cobranca_checks_presentes' ELSE 'FALHA:cobranca_checks_presentes' END;
