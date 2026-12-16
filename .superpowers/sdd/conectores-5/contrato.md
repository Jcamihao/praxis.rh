# Item 5 dos conectores: visão "como a folha vê" o mês do Ponto (haiku, medium; revisor sonnet depois)

Worktree EXCLUSIVA /home/caminhao/coding/praxis-wt-conectores, branch feat/folha-visao-ponto (criada a partir de feat/folha-teto-he, que traz tetoHeMensalMinutos e minutosHeAcimaDoTeto; ainda não mergeada na develop). NÃO use praxis-wt-develop. Backend SÓ, nenhuma tela. backend/node_modules é link. Plano aprovado: docs/superpowers/plans/2026-12-16-conectores-onda1-ponto-folha.md na branch docs/planos-conectores (trecho abaixo).

## Estado real a conferir antes de codar
CompetenciasService.lerPeriodo (backend/src/folha/competencias.service.ts) monta as entradas da consolidação (batidas, ausências, afastamentos do DP, parâmetros do mestre). Reaproveite sem duplicar: extraia para provider/função compartilhada só se não for reutilizável como está. A dependência é Folha expõe, Ponto delega: PontoModule importa FolhaModule (ou o provider exportado), nunca o contrário; cheque dependência circular de módulos. Padrões de rota/papéis/Cache-Control/auditoria: copie de um GET existente do ponto.controller.ts e de folha controllers.

## Review Focus (cada item vira teste)
- Calcula na hora e NÃO grava: nenhuma linha nova em ConsolidacaoVinculo nem em outra tabela (provar por contagem antes/depois).
- Sem FOLHA ligada = 404; vínculo de outro escritório = 404 (RLS); ano/mes inválidos (mes=13, mes=0, ano absurdo, não numérico) = 400.
- Vínculo sem MestreFolha devolve a visão com os parâmetros PADRAO de consolidacao-ponto.ts, não 500; tetoHeMensalMinutos null nesse caso.
- Rota declarada ANTES de @Get(':vinculoId') (senão cai no parâmetro).
- Papéis ADMIN e ANALISTA; outros papéis 403; sem token 401.
- Competência já CONSOLIDADA/FECHADA: a visão ainda calcula na hora (não lê o snapshot gravado) e não altera nada.

## Task (plano aprovado)
### Task 2: Item 5, mês do Ponto "como a folha vê"

**Files:**
- Create: `backend/src/folha/visao-folha.service.ts` (+ spec): a Folha expõe, o Ponto só delega; **não** inverter a dependência Folha para Ponto
- Modify: `backend/src/ponto/ponto.controller.ts` (rota `GET /ponto/:vinculoId/visao-folha?ano=&mes=`, declarada **antes** de `@Get(':vinculoId')` para não cair no parâmetro) e `ponto.module.ts`
- Test: `backend/test/folha-visao.e2e-spec.ts`

**Interfaces:**
- Consumes: `consolidarPonto` e o leitor de período de `CompetenciasService.lerPeriodo` (extrair para provider compartilhado só se não for reutilizável como está).
- Produces: `VisaoFolhaService.visao(tx, ator, vinculoId, ano, mes)` devolvendo `{ periodo: { de: string; ate: string }; snapshot: SnapshotConsolidado; parametros: { noturnoDas: string; noturnoAte: string; horaNoturnaMinutos: number; tetoHeMensalMinutos: number | null } }`. Calcula na hora e **não grava**.

- [ ] **Step 1: e2e**: vínculo com batida 22:00 a 06:00: `GET` devolve `snapshot.minutosNoturnos > 0` e nenhuma linha nova em `ConsolidacaoVinculo`; sem FOLHA ligada = 404; vínculo de outro escritório = 404; `mes=13` = 400. Expected: FAIL.
- [ ] **Step 2: implementar** serviço e rota (papéis ADMIN e ANALISTA; `Cache-Control: no-store`; auditoria `LEU`).
- [ ] **Step 3: sem mestre**: vínculo sem `MestreFolha` devolve a visão com os parâmetros `PADRAO` de `consolidacao-ponto.ts`, não 500.
- [ ] **Step: gate** — Run: `npx jest --runInBand test/folha-visao.e2e-spec.ts`. Expected: verde; depois `npx tsc --noEmit -p tsconfig.build.json` limpo, `eslint` e `prettier --check` nos arquivos tocados.
- [ ] **Step: revisão** — revisor sonnet lê o diff (obrigatório se tocar dado de saúde, assinatura ou papel); 3 mutantes (um por vez, só o spec afetado), registrar mortos e sobreviventes.
- [ ] **Step: commit** — arquivos explícitos, Conventional Commits em português, `Co-Authored-By` no fim.



## Regras da máquina e do dono
nice -n 19 ionice -c3 taskset -c 0,1; NODE_OPTIONS=--max-old-space-size=1024; Jest --runInBand um arquivo por vez; build, lint e testes nunca juntos; e2e só dos arquivos tocados, Postgres descartável (docker run --rm --memory 384m --cpus 0.5, porta livre conferida com ss -ltn — sugestão 55460 —, NUNCA tocar praxis-rh-dp na 5438 nem lixofortaleza-*; senhas dev públicas em docker/initdb/01-roles.sql; PRAXIS_RH_MASTER_KEY = openssl rand -hex 32; DATABASE_URL (praxis_rh_app) e DATABASE_URL_OWNER; prisma migrate deploy com a URL do owner; jest --config ./test/jest-e2e.json). Remover tudo no fim e conferir porta sem listener. Testes de data em UTC, America/Sao_Paulo, Asia/Tokyo. Depois tsc --noEmit -p tsconfig.build.json, eslint e prettier --check só nos arquivos tocados. Clean Architecture/Clean Code/SOLID. 3 mutantes, um por vez, só o spec afetado (ex.: remover o filtro de FOLHA ligada; gravar o snapshot; trocar o padrão sem mestre); registre mortos/sobreviventes/equivalentes. Rode também os specs de ponto e folha que o diff tocar. NÃO commitar, NÃO mergear, NÃO pushar. Escreva .superpowers/sdd/conectores-5/relatorio.md curto: arquivos, números, mutantes, decisões fora do contrato, NÃO verificado. Português, caveman, curto.
