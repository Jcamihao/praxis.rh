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
