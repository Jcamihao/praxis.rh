# Revisao: Ferias e Ausencias (backend)

Revisor: sonnet. Branch feat/ferias. Sem push, sem merge.

## Achados

Contrato, migrations, RLS (ENABLE+FORCE, NULLIF, WITH CHECK), grants (SELECT/INSERT; UPDATE so em inicio, fim, situacao, observacao, canceladoEm; sem DELETE; nenhum grant novo alem do contrato), FK composta, AAD da observacao, CSRF, no-store, auditoria na mesma transacao sem observacao, 404 generico e ordem de rotas conferidos no diff e por mutante. Nenhum bug de producao encontrado; nenhuma mudanca em codigo de producao foi necessaria. Clean Architecture/SOLID: regras puras em regras.ts, service orquestra, controller fino; sem violacao que justifique refatorar.

Lacunas de teste (10 mutantes sobreviveram, todos agora mortos): escritorioId no where do service nao era coberto (so a RLS protegia); observacao em console, em mensagem de erro e na auditoria do PATCH; "hoje" do saldo em UTC; no-store nas escritas; RequerModulo no saldo-ferias; escritorioId no lock do vinculo.

## Commits (feat/ferias)

- 96e1a25 test(ferias): testes que matam mutantes sobreviventes (inclui novo saldo-ferias.service.spec.ts)
- b81f240 docs(ferias): registro de mutantes da revisao (docs/MUTANTES-FERIAS.md)
- (este relatorio vai em commit proprio)

## Mutantes

Ver docs/MUTANTES-FERIAS.md: 38 linhas; 10 sobreviventes, todos mortos com teste novo; M22 (rota fixa depois de :id) equivalente; corrida: sem o FOR UPDATE ferias-corrida falha.

## Numeros reais

- build ok; lint ok; format:check ok; scan:segredos ok (504 arquivos)
- Unitarios completos: Test Suites: 65 passed, 65 total; Tests:       784 passed, 784 total
- Unitarios src/ferias: 4 suites, 48 testes
- E2E ferias 32, corrida 2, ferias-rls 10
- E2E que o dev nao rodou, todos verdes: admissoes-busca 21, admissoes-indicadores 8, conferencia 20, exportacao 25, armazenamento 13, auditoria 9, sessao 24, empresas 17, auth 23, boot 2, publico 36
- Tambem: grants 37, modulos 21, admissoes 18, pessoas 10, lembretes 20
- Serial completo (sem armazenamento-minio): 14 suites, 154 testes

## NAO verificado

- armazenamento-minio (precisa MinIO).
- M23: fuso da regra "ferias so para vinculo ativo" mora em pessoas/regras, nao mutado aqui.
- Calendario com mes de ano 0000 (Date.UTC trata ano 0 como 1900): nao testado, caso de borda irrelevante.
- Limites ja listados pelo dev (fracao isolada de 5 a 13 dias aceita; LEU por resposta) seguem como decisoes abertas do dono.
- Front, HANDOFF.md.
