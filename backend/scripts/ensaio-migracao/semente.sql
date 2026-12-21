-- Semente do ensaio de migration (ver README.md). Roda como superuser com
-- session_replication_role = replica (pula FKs de proposito; o dado segue coerente mesmo assim).
-- Uma linha realista por tabela que as migrations posteriores a v0.5.6 alteram (ALTER/UPDATE/DELETE),
-- mais as tabelas que elas referenciam. Valores validos para as CHECKs da v0.5.6.
-- Ids fixos de teste. Dados ficticios: CPF e CNPJ de exemplo, senha inexistente.
-- Ao criar migration que altera tabela nova, adicione aqui uma linha dela (checar-cobertura.sh cobra).

INSERT INTO "Escritorio" ("id", "nome") VALUES
  ('11111111-1111-4111-8111-111111111111', 'Escritorio Ensaio');

INSERT INTO "Usuario" ("id", "escritorioId", "nome", "email", "senhaHash", "papel", "ativo") VALUES
  ('22222222-2222-4222-8222-222222222222', '11111111-1111-4111-8111-111111111111', 'Admin Ensaio', 'admin.ensaio@exemplo.test', 'SEM-LOGIN-ENSAIO', 'ADMIN', true);

INSERT INTO "ModuloEscritorio" ("escritorioId", "modulo", "ativo") VALUES
  ('11111111-1111-4111-8111-111111111111', 'FOLHA', true);

INSERT INTO "EmpresaCliente" ("id", "escritorioId", "nome", "cnpj", "regimeTributario", "grauRisco", "fap") VALUES
  ('33333333-3333-4333-8333-333333333333', '11111111-1111-4111-8111-111111111111', 'Comercio Exemplo Ltda', '12345678000195', 'SIMPLES', 2, 1.0000);

INSERT INTO "Pessoa" ("id", "escritorioId", "nome", "cpf", "email") VALUES
  ('44444444-4444-4444-8444-444444444444', '11111111-1111-4111-8111-111111111111', 'Maria Exemplo', '52998224725', 'maria.exemplo@exemplo.test');

INSERT INTO "Admissao" ("id", "escritorioId", "empresaClienteId", "pessoaId", "cargo", "dataInicio", "status", "criadoPorId") VALUES
  ('55555555-5555-4555-8555-555555555555', '11111111-1111-4111-8111-111111111111', '33333333-3333-4333-8333-333333333333', '44444444-4444-4444-8444-444444444444', 'Auxiliar Administrativo', '2026-12-01', 'EM_CONFERENCIA', '22222222-2222-4222-8222-222222222222');

INSERT INTO "Vinculo" ("id", "escritorioId", "pessoaId", "empresaClienteId", "cargo", "dataAdmissao", "admissaoId", "criadoPorId", "area") VALUES
  ('66666666-6666-4666-8666-666666666666', '11111111-1111-4111-8111-111111111111', '44444444-4444-4444-8444-444444444444', '33333333-3333-4333-8333-333333333333', 'Auxiliar Administrativo', '2026-12-01', '55555555-5555-4555-8555-555555555555', '22222222-2222-4222-8222-222222222222', 'Administrativo');

-- AUSENCIA: ferias previstas do vinculo (origem DIRETA; feriasColetivasId nulo).
INSERT INTO "Ausencia" ("id", "escritorioId", "vinculoId", "tipo", "inicio", "fim", "situacao", "criadoPorId", "origem") VALUES
  ('dddddddd-dddd-4ddd-8ddd-000000000001', '11111111-1111-4111-8111-111111111111', '66666666-6666-4666-8666-666666666666', 'FERIAS', '2027-02-01', '2027-02-15', 'PREVISTA', '22222222-2222-4222-8222-222222222222', 'DIRETA');

-- ADMISSAO: eventoId = id da admissao (a migration do desligamento copia eventoId para admissaoId).
-- Coluna admissaoId so existe a partir da migration do desligamento (v0.6.0+). Antes, a linha vai sem ela.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'Checklist' AND column_name = 'admissaoId') THEN
    INSERT INTO "Checklist" ("id", "escritorioId", "empresaClienteId", "templateCodigo", "evento", "eventoId", "admissaoId") VALUES
      ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', '11111111-1111-4111-8111-111111111111', '33333333-3333-4333-8333-333333333333', 'ADMISSAO', 'ADMISSAO', '55555555-5555-4555-8555-555555555555', '55555555-5555-4555-8555-555555555555');
  ELSE
    INSERT INTO "Checklist" ("id", "escritorioId", "empresaClienteId", "templateCodigo", "evento", "eventoId") VALUES
      ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', '11111111-1111-4111-8111-111111111111', '33333333-3333-4333-8333-333333333333', 'ADMISSAO', 'ADMISSAO', '55555555-5555-4555-8555-555555555555');
  END IF;
END $$;

INSERT INTO "Lembrete" ("id", "escritorioId", "titulo", "venceEm", "admissaoId", "criadoPorId") VALUES
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', '11111111-1111-4111-8111-111111111111', 'Enviar ASO admissional', '2026-12-30', '55555555-5555-4555-8555-555555555555', '22222222-2222-4222-8222-222222222222');

INSERT INTO "PendenciaRegra" ("id", "escritorioId", "origem", "chave", "empresaClienteId", "pessoaId", "vinculoId", "titulo", "venceEm", "estado") VALUES
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '11111111-1111-4111-8111-111111111111', 'DOCUMENTO_VENCENDO', 'ensaio:documento:1', '33333333-3333-4333-8333-333333333333', '44444444-4444-4444-8444-444444444444', '66666666-6666-4666-8666-666666666666', 'Documento vencendo', '2027-01-15', 'SUGERIDA');

INSERT INTO "MestreFolha" ("id", "escritorioId", "vinculoId", "cbo", "criadoPorId") VALUES
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '11111111-1111-4111-8111-111111111111', '66666666-6666-4666-8666-666666666666', '5143-20', '22222222-2222-4222-8222-222222222222');

INSERT INTO "CompetenciaFolha" ("id", "escritorioId", "empresaClienteId", "ano", "mes") VALUES
  ('77777777-7777-4777-8777-777777777777', '11111111-1111-4111-8111-111111111111', '33333333-3333-4333-8333-333333333333', 2026, 11);

INSERT INTO "FolhaLinha" ("id", "escritorioId", "empresaClienteId", "competenciaId", "vinculoId", "liquido", "baseInss", "baseIrrf", "baseFgts", "avisos", "calculadaEm") VALUES
  ('88888888-8888-4888-8888-888888888888', '11111111-1111-4111-8111-111111111111', '33333333-3333-4333-8333-333333333333', '77777777-7777-4777-8777-777777777777', '66666666-6666-4666-8666-666666666666', 100000, 100000, 100000, 100000, '[]', '2026-12-01 10:00:00');

INSERT INTO "FolhaVerba" ("id", "escritorioId", "linhaId", "codigo", "evento", "valor", "base", "tratamento") VALUES
  ('99999999-9999-4999-8999-999999999999', '11111111-1111-4111-8111-111111111111', '88888888-8888-4888-8888-888888888888', '0001', 'PROVENTO', 100000, 100000, '{}');
