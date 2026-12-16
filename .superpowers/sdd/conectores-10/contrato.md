# Item 10 dos conectores: folha por empresa no Início + pendência FOLHA_ATRASADA (haiku, medium; revisor sonnet depois)

Worktree EXCLUSIVA /home/caminhao/coding/praxis-wt-conectores, branch feat/folha-inicio-atrasada, criada a partir da develop ATUAL (4ef17e9): NÃO traz os itens 4, 5, 2, 1, 8b (ainda não mergeados). NÃO use praxis-wt-develop. Backend SÓ, nenhuma tela. backend/node_modules é link e o client Prisma gerado nele é de OUTRA branch (tem colunas que não existem aqui): ANTES de rodar qualquer coisa rode npx prisma generate nesta branch. Sem migration de schema nesta task, EXCETO o CHECK de origem da pendência (veja abaixo).

## Decisão do dono (aprovada 2026-12-16)
Competência "atrasada" a partir do 5º dia útil do mês seguinte (CLT art. 459 §1º), usando os dias não úteis do escritório; validar a regra com o contador antes de produção.

## Estado real a conferir antes de codar
- InicioService.inicio (backend/src/inicio/inicio.service.ts) conhece só PONTO e FERIAS; GET /inicio sem campo de folha. Estados da competência: ABERTA, CONSOLIDADA, CALCULADA, FECHADA (model competenciaFolha; veja como o ponto.service/inicio consulta módulos ligados via ModulosService.estaAtivo).
- Padrão de fonte de pendência a copiar: backend/src/lembretes/pendencias/fontes/fonte-mestre-incompleto.ts (+ spec) e o registro em lembretes.module.ts e tipos.ts. ATENÇÃO (item 4 já passou por isso): a nova origem FOLHA_ATRASADA precisa entrar no CHECK "PendenciaRegra_origem_check" por migration nova (copie o padrão da migration de FOLHA_MESTRE_INCOMPLETO: DROP CONSTRAINT + ADD CONSTRAINT com TODAS as origens existentes NESTA branch + a nova; confira a última migration do CHECK na develop; o nome da migration deve ter timestamp maior que o da última migration existente aqui) e nos 3 arquivos de FRONT que listam origens NÃO mexa (telas ficam para o fim; só backend).
- Dias não úteis: backend/src/dp/dias-nao-uteis.ts (diasNaoUteisDoEscritorio) e hojeEmSaoPaulo (comum/datas). Dia útil = não sábado/domingo e não dia não útil do escritório. Dias civis AAAA-MM-DD, sem Date com horário.
- Competência de referência: o MÊS ANTERIOR ao mês de "hoje" (ex.: hoje 2026-12-08 => competência 2026-11; prazo = 5º dia útil de dezembro).
- RLS/escritorioId do ator, auditoria LEU onde o repo audita leitura; só com FOLHA ligada; máximo 50 empresas no resumo (ordenadas por nome), com flag/aviso de truncado se passar.

## Review Focus (cada item vira teste)
- GET /inicio sem FOLHA ligada: folha = null e competenciaFolha NÃO consultada (mock sem chamadas); campo novo não quebra o front atual (campo extra no JSON; testes existentes do Início continuam verdes sem mudança de expectativa).
- 5º dia útil: dezembro/2026 sem feriados = 2026-12-07; com 2026-12-03 não útil = 2026-12-08; mês que começa em sábado/domingo; janeiro com 1º de janeiro; fevereiro bissexto.
- Empresa com competência FECHADA no mês anterior: nunca atrasada; sem competência (SEM_COMPETENCIA): atrasada só depois do prazo; competência CALCULADA/CONSOLIDADA/ABERTA depois do prazo: atrasada; no dia do prazo (hoje == 5º dia útil): NÃO atrasada (passou do prazo = hoje > prazo).
- Empresa inativa/arquivada ou sem vínculos: não entra na pendência (defina conforme o repo: só empresas com algum vínculo ativo no mês); documente.
- Pendência some ao FECHAR a competência (motor resolve o que sai da coleta); chave FOLHAATR:<empresaId>:<ano>-<mm>; venceEm = o 5º dia útil; título sem dado sensível, tituloDaPendencia como nas outras fontes.
- Outro escritório não vê (RLS); ANALISTA e ADMIN iguais.

## Task (plano aprovado)
### Task 3: Item 10, folha por empresa no Início

**Files:**
- Modify: `backend/src/inicio/inicio.service.ts` (campo `folha` no retorno, só com FOLHA ligada), `backend/src/inicio/inicio.module.ts`
- Create: `backend/src/folha/resumo-folha.service.ts` (+ spec): `resumoPorEmpresa(escritorioId: string, hoje: string): Promise<{ empresaClienteId: string; nome: string; ano: number; mes: number; estado: EstadoCompetencia | 'SEM_COMPETENCIA'; atrasada: boolean }[]>`
- Create: `backend/src/lembretes/pendencias/fontes/fonte-folha-atrasada.ts` (+ spec), origem `FOLHA_ATRASADA` (chave `FOLHAATR:<empresaId>:<ano>-<mm>`) em `tipos.ts` e `lembretes.module.ts`
- Test: `backend/src/inicio/inicio.service.spec.ts`, `backend/test/inicio-folha.e2e-spec.ts`

**Interfaces:**
- Consumes: `diasNaoUteisDoEscritorio` (`backend/src/dp/dias-nao-uteis.ts`) e `hojeEmSaoPaulo`.
- Produces: `GET /inicio` ganha `folha: ReturnType<ResumoFolhaService['resumoPorEmpresa']> | null`; `atrasada = true` só quando a competência do mês anterior não está FECHADA e hoje passou do 5º dia útil (decisão 2).

- [ ] **Step 1: teste da regra pura** `quintoDiaUtil(ano, mes, diasNaoUteis): string`: dezembro de 2026 sem feriados devolve `'2026-12-07'` (1/12 terça; 5º dia útil = segunda 7); com `2026-12-03` não útil devolve `'2026-12-08'`. FAIL.
- [ ] **Step 2: serviço de resumo**: empresa sem competência no mês anterior = `SEM_COMPETENCIA` e `atrasada` só depois do prazo; empresa FECHADA = nunca atrasada. Spec com 3 empresas.
- [ ] **Step 3: Início**: sem FOLHA = `folha: null` e `competenciaFolha` **não** consultado (mock sem chamadas); com FOLHA = lista ordenada por nome, no máximo 50 empresas.
- [ ] **Step 4: `FonteFolhaAtrasada`**: um candidato por empresa atrasada, `venceEm` = o 5º dia útil; spec: fechar a competência tira o candidato.
- [ ] **Step: gate** — Run: `npx jest --runInBand src/inicio/inicio.service.spec.ts`. Expected: verde; depois `npx tsc --noEmit -p tsconfig.build.json` limpo, `eslint` e `prettier --check` nos arquivos tocados.
- [ ] **Step: revisão** — revisor sonnet lê o diff (obrigatório se tocar dado de saúde, assinatura ou papel); 3 mutantes (um por vez, só o spec afetado), registrar mortos e sobreviventes.
- [ ] **Step: commit** — arquivos explícitos, Conventional Commits em português, `Co-Authored-By` no fim.



## Regras da máquina e do dono
nice -n 19 ionice -c3 taskset -c 0,1; NODE_OPTIONS=--max-old-space-size=1024; antes de cada lote pesado confira free -m e uptime (load > 3 ou memória disponível < 2 GB: espere 30 s). Jest --runInBand um arquivo por vez com sleep 3; build, lint e testes nunca juntos; unit em TZ=UTC, America/Sao_Paulo, Asia/Tokyo. e2e: o novo inicio-folha.e2e-spec.ts + inicio e2e existentes + folha-consolidacao + lembretes (os e2e de pendências que existirem) + serial lembretes-rls e folha-rls, Postgres descartável (docker run --rm --memory 384m --cpus 0.5, porta livre conferida com ss -ltn — use 55472 —, NUNCA tocar praxis-rh-dp na 5438 nem lixofortaleza-*; senhas dev públicas em docker/initdb/01-roles.sql; PRAXIS_RH_MASTER_KEY = openssl rand -hex 32; DATABASE_URL (praxis_rh_app) e DATABASE_URL_OWNER; prisma migrate deploy com a URL do owner; jest --config ./test/jest-e2e.json, e jest-e2e-serial.json para *-rls). Remover o contêiner no fim e confirmar a porta sem listener. tsc --noEmit -p tsconfig.build.json, eslint e prettier --check só nos arquivos tocados (não rode prisma format no schema inteiro). Clean Architecture/Clean Code/SOLID: regra em função pura em folha/regras/. 3 mutantes, um por vez, só o spec afetado (ex.: > trocado por >=; fonte sem o filtro de FOLHA; FECHADA tratada como atrasada). NÃO commitar, NÃO mergear, NÃO pushar. Escreva .superpowers/sdd/conectores-10/relatorio.md curto: arquivos, números, mutantes, decisões fora do contrato, NÃO verificado. Português, caveman, curto.
