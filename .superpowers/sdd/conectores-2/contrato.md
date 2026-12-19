# Item 2 dos conectores: ajuste de batida em competência fechada vira "tardio" (haiku, medium; revisor sonnet depois)

Worktree EXCLUSIVA /home/caminhao/coding/praxis-wt-conectores, branch feat/folha-ajuste-tardio (criada a partir de feat/folha-visao-ponto, que traz os itens 4 e 5 ainda não mergeados). NÃO use praxis-wt-develop. Backend SÓ, nenhuma tela. backend/node_modules é link. Migration nova é aditiva (coluna nula): prisma generate permitido.

## Estado real a conferir antes de codar
- backend/src/ponto/marcacoes.service.ts: hoje PUT e DELETE de dia de marcação. Confira como o mês fechado é tratado HOJE (ausencias.service.ts ~500 consulta competenciaFolha FECHADAS e BLOQUEIA ausência; marcação não deve bloquear: o ponto é fonte, ajuste tardio é permitido e sinalizado).
- A competência fechada NÃO é reaberta nem alterada; nenhuma linha de folha nova (ConsolidacaoVinculo/FolhaVerba etc.). A grant de coluna segue o padrão do repo (GRANT UPDATE por coluna só se a coluna for atualizada pelo app; confira outras migrations de MarcacaoPonto). RLS intacta.
- Fuso: o dia da marcação é dia civil (America/Sao_Paulo no ponto); competenciaFechadaDoDia recebe 'AAAA-MM-DD'.
- Resposta de PUT/DELETE ganha tardia: string | null. Mantenha compatibilidade dos demais campos.
- ajustesTardios entra em SnapshotConsolidado como campo NOVO: snapshots antigos sem o campo continuam válidos (ausente = 0), igual ao que foi feito com minutosHeAcimaDoTeto (veja entrada.ts: CAMPOS_MINUTOS, snapshotZerado, snapshotValido, aplicarCorrecao; ajustesTardios NÃO é editável pelo PATCH). O aviso "ajuste tardio de <AAAA-MM>: acertar por estorno" vai em avisos do consolidado seguinte (competência consolidada depois), sem alterar valores.
- Defina com clareza qual período conta: marcações com tardiaDaCompetencia preenchida cujo registro/ajuste ocorreu DENTRO do período da competência consolidada seguinte (ex.: ajuste feito em dezembro numa batida de novembro fechado entra no consolidado de dezembro). Documente a regra no relatório.

## Review Focus (cada item vira teste)
- PUT/DELETE em mês fechado: 200, grava, tardia 'AAAA-MM', competência continua FECHADA, contagem de linhas de folha igual antes/depois, reabrir nunca chamado.
- PUT em mês aberto: tardia null. Dia limite (último dia do mês fechado vs primeiro do seguinte). Duas competências fechadas (o dia cai só em uma). Outro escritório: não vê a competência (RLS), tardia null.
- Mesmo dia ajustado duas vezes: ajustesTardios conta marcações ou dias? Defina (recomendado: dias distintos) e teste.
- DELETE de dia em mês fechado também marca tardia (a remoção muda o resultado do mês).
- Idempotência: repetir o PUT idêntico não duplica contagem.

## Task (plano aprovado)
### Task 3: Item 2, ajuste de batida em competência fechada vira "tardio"

**Files:**
- Modify: `backend/prisma/schema.prisma` (`MarcacaoPonto.tardiaDaCompetencia String?` guarda `AAAA-MM`) e migration `..._marcacao_tardia`
- Modify: `backend/src/ponto/marcacoes.service.ts` (PUT e DELETE de dia), `entrada.ts` (`SnapshotConsolidado.ajustesTardios: number`), `consolidacao-ponto.ts`
- Create: `backend/src/ponto/regras/competencia-fechada.ts` (+ spec): `competenciaFechadaDoDia(fechadas: { ano: number; mes: number }[], dia: string): string | null`
- Test: `backend/test/ponto-tardio.e2e-spec.ts`

**Interfaces:**
- Produces: resposta de PUT/DELETE de marcação ganha `tardia: string | null` (AAAA-MM da competência já fechada); `ajustesTardios` = marcações tardias do período consolidado seguinte.

- [ ] **Step 1: teste da função**: com `[{ ano: 2026, mes: 11 }]`, `'2026-11-30'` devolve `'2026-11'`; `'2026-12-01'` devolve `null`; lista vazia devolve `null`. FAIL.
- [ ] **Step 2: implementar** a função; `marcacoes.service.ts` consulta as `competenciaFolha` FECHADAS da empresa do vínculo (mesma consulta de `ausencias.service.ts` ~500) **sem bloquear**.
- [ ] **Step 3: e2e**: fechar a competência e dar PUT de batida no mês fechado: 200, grava, `tardia: '2026-11'`, competência continua FECHADA, nenhuma linha de folha nova, `reabrir` não é chamado. PUT em mês aberto: `tardia: null`.
- [ ] **Step 4: consolidado seguinte** soma `ajustesTardios` e põe o aviso "ajuste tardio de <AAAA-MM>: acertar por estorno" em `avisos`, sem alterar valores.
- [ ] **Step: gate** — Run: `npx jest --runInBand src/ponto/regras/competencia-fechada.spec.ts`. Expected: verde; depois `npx tsc --noEmit -p tsconfig.build.json` limpo, `eslint` e `prettier --check` nos arquivos tocados.
- [ ] **Step: revisão** — revisor sonnet lê o diff (obrigatório se tocar dado de saúde, assinatura ou papel); 3 mutantes (um por vez, só o spec afetado), registrar mortos e sobreviventes.
- [ ] **Step: commit** — arquivos explícitos, Conventional Commits em português, `Co-Authored-By` no fim.



## Regras da máquina e do dono
nice -n 19 ionice -c3 taskset -c 0,1; NODE_OPTIONS=--max-old-space-size=1024; Jest --runInBand um arquivo por vez; build, lint e testes nunca juntos; e2e só dos arquivos tocados + ponto.e2e + ponto-cenarios + folha-consolidacao + folha-visao, Postgres descartável (docker run --rm --memory 384m --cpus 0.5, porta livre conferida com ss -ltn — sugestão 55462 —, NUNCA tocar praxis-rh-dp na 5438 nem lixofortaleza-*; senhas dev públicas em docker/initdb/01-roles.sql; PRAXIS_RH_MASTER_KEY = openssl rand -hex 32; DATABASE_URL (praxis_rh_app) e DATABASE_URL_OWNER; prisma migrate deploy com URL do owner; jest --config ./test/jest-e2e.json; os *-rls só rodam com a config serial). Remover tudo no fim e conferir porta sem listener. Testes de data em UTC, America/Sao_Paulo, Asia/Tokyo. tsc --noEmit -p tsconfig.build.json, eslint e prettier --check só nos arquivos tocados. Clean Architecture/Clean Code/SOLID: regra pura em ponto/regras/. 3 mutantes, um por vez, só o spec afetado (ex.: limite do dia <= vs <; não marcar tardia no DELETE; contar marcações em vez de dias); registre mortos/sobreviventes/equivalentes. NÃO commitar, NÃO mergear, NÃO pushar. Escreva .superpowers/sdd/conectores-2/relatorio.md curto: arquivos, números, mutantes, decisões fora do contrato, NÃO verificado. Português, caveman, curto.
