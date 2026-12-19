-- Semente POS-HEAD (opcional): linhas de tabelas que so existem depois das migrations do HEAD.
-- Roda como superuser, com as FKs LIGADAS, depois do migrate do HEAD (PASSO 4c do ensaio). Cada tabela
-- nova com CHECK/FK relevante ganha ao menos uma linha realista aqui; as verificacoes ficam em verificacoes.sql.
-- Ids de Escritorio, Usuario, EmpresaCliente, Vinculo e CompetenciaFolha vem de semente.sql.

INSERT INTO "DescontoFolha" ("id", "escritorioId", "empresaClienteId", "competenciaId", "vinculoId", "tipo", "valorCentavos", "descricao", "autorizacaoEm", "autorizacaoRef", "situacao", "propostoPorId", "aprovadoPorId", "aprovadoEm") VALUES
  ('99999999-9999-4999-8999-000000000001', '11111111-1111-4111-8111-111111111111', '33333333-3333-4333-8333-333333333333', '77777777-7777-4777-8777-777777777777', '66666666-6666-4666-8666-666666666666', 'UNIFORME', 4500, NULL, '2026-11-10', 'cifrado-ensaio-1', 'PROPOSTO', '22222222-2222-4222-8222-222222222222', NULL, NULL),
  ('99999999-9999-4999-8999-000000000002', '11111111-1111-4111-8111-111111111111', '33333333-3333-4333-8333-333333333333', '77777777-7777-4777-8777-777777777777', '66666666-6666-4666-8666-666666666666', 'OUTROS', 2000, 'cifrado-ensaio-desc', '2026-11-10', 'cifrado-ensaio-2', 'APROVADO', '22222222-2222-4222-8222-222222222222', '22222222-2222-4222-8222-222222222222', '2026-11-12 10:00:00'),
  ('99999999-9999-4999-8999-000000000003', '11111111-1111-4111-8111-111111111111', '33333333-3333-4333-8333-333333333333', '77777777-7777-4777-8777-777777777777', '66666666-6666-4666-8666-666666666666', 'PLANO_SAUDE', 8000, NULL, '2026-11-10', 'cifrado-ensaio-3', 'CANCELADO', '22222222-2222-4222-8222-222222222222', NULL, NULL);
