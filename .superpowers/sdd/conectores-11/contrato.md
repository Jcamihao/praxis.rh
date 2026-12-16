# Item 11 dos conectores: calendário de obrigações como dado + pendência OBRIGACAO_VENCENDO (haiku, medium; revisor sonnet depois)

Worktree EXCLUSIVA /home/caminhao/coding/praxis-wt-conectores, branch feat/folha-obrigacoes, criada a partir da develop ATUAL (4ef17e9): NÃO traz os itens 4, 5, 2, 1, 8b, 10 (ainda não mergeados). NÃO use praxis-wt-develop. Backend SÓ, nenhuma tela. backend/node_modules é link e o client Prisma gerado nele é de OUTRA branch: ANTES de rodar qualquer coisa rode npx prisma generate nesta branch. Sem tabela nova: reusa TabelaLegal (tipo='OBRIGACOES').

## Decisão do dono (aprovada 2026-12-16)
Começar com FGTS (dia 20 do mês seguinte), DCTFWeb (dia 15 do mês seguinte) e aviso de férias (30 dias antes do gozo). As datas só valem em produção depois de conferidas com o contador; a tabela é DADO, não código. Homologação sindical fora da v1.

## Estado real a conferir antes de codar
- TabelaLegal (schema.prisma): tipo, de, ate, parametros Json; retificação entra com vigência nova (veja folha/tabelas.ts e a migration 20261??? de tabela_prazo_afastamento do DP e a carga de tabelas da folha para o padrão exato da migration de carga: GRANTs, RLS (TabelaLegal é global/sem escritório?), unique, formato de parametros). Leia como outras tabelas de regra como dado são lidas (função de leitura vigente por data).
- Padrão de fonte: lembretes/pendencias/fontes/fonte-mestre-incompleto.ts (+spec), registro em lembretes.module.ts e tipos.ts. A origem nova OBRIGACAO_VENCENDO precisa entrar no CHECK "PendenciaRegra_origem_check" por migration: refaça o CHECK com TODAS as origens existentes NESTA branch + a nova (copie o padrão da migration de FOLHA_MESTRE_INCOMPLETO; timestamp maior que a última migration daqui). ATENÇÃO: outras branches (itens 4 e 10) também refazem esse CHECK com as suas origens; eu farei uma migration de merge com todas as origens ao juntar; NÃO tente prever as outras.
- Dias não úteis: backend/src/dp/dias-nao-uteis.ts (diasNaoUteisDoEscritorio) e hojeEmSaoPaulo / RELOGIO injetável (veja backend/src/pessoas/relogio e como inicio e outras fontes usam; e2e fixam o dia com criarApp(relogio) se existir em test/auth-fixtures.ts; se não existir nesta branch, faça overrideProvider(RELOGIO) no próprio e2e). Datas civis AAAA-MM-DD, sem Date com horário.
- InicioService (backend/src/inicio/inicio.service.ts): ganha lista obrigacoes do mês só com FOLHA ligada (sem FOLHA = null/ausente e SEM consultar TabelaLegal para esse fim); campo extra no JSON não pode quebrar os testes existentes do Início. (A branch do item 10 também mexe nesse arquivo: mantenha o diff mínimo e localizado, conflito é resolvido por mim.)
- Aviso de férias: DIAS_ANTES_DO_GOZO usa o início do gozo das férias programadas do escritório (veja o modelo de férias/programação e quais estados contam: só gozo futuro programado/aprovado; cancelado não); uma pendência por férias.

## Review Focus (cada item vira teste)
- vencimentoDaObrigacao: cobertura da tabela do plano (20/12/2026 domingo => 2026-12-18; com 18 não útil => 17; 30 dias antes de 2027-02-01 => 2027-01-01; com 2027-01-01 não útil => 2026-12-31); virada de ano; sábado; dia 15/20 em feriado; dia 31/30 inexistente não se aplica (dias fixos).
- Retificar a tabela (vigência nova) fecha a anterior, NÃO muda a pendência já resolvida e NÃO duplica a pendência aberta (chave estável OBRIG:<empresaId>:<codigo>:<AAAA-MM>).
- Sem FOLHA = nenhuma pendência; competência já FECHADA não gera a do FGTS do mesmo mês (defina a regra e documente: o que "FECHADA" evita? FGTS do mês de referência cuja folha já fechou).
- Janela: pendência só entra "nos próximos 7 dias" do vencimento (e vencida recente?) defina e documente; título sem dado sensível; só empresas ativas; limite de candidatos com completa=false; RLS/escritorioId do ator.
- Tabela vazia/sem vigência para a data: sem pendência e sem 500.

## Task (plano aprovado)
### Task 1: Item 11, calendário de obrigações

**Files:**
- Create: `backend/src/folha/regras/obrigacoes.ts` (+ spec) e `backend/prisma/migrations/<ts>_tabela_obrigacoes/migration.sql` (só a carga inicial em `TabelaLegal`, igual à migration de `tabela_prazo_afastamento`)
- Create: `backend/src/lembretes/pendencias/fontes/fonte-obrigacao-vencendo.ts` (+ spec); origem `OBRIGACAO_VENCENDO` em `tipos.ts` e `lembretes.module.ts`
- Modify: `backend/src/inicio/inicio.service.ts` (lista `obrigacoes` do mês, com FOLHA ligada)
- Test: `backend/src/folha/regras/obrigacoes.spec.ts`, `backend/test/obrigacoes.e2e-spec.ts`

**Interfaces:**
- Produces: `type Obrigacao = { codigo: string; rotulo: string; regra: { tipo: 'DIA_DO_MES_SEGUINTE'; dia: number } | { tipo: 'DIAS_ANTES_DO_GOZO'; dias: number } }`; função pura `vencimentoDaObrigacao(regra, referencia: { ano: number; mes: number } | { gozoInicio: string }, diasNaoUteis: readonly string[]): string` (data `AAAA-MM-DD`; fim de semana ou dia não útil antecipa para o dia útil anterior); chave da pendência `OBRIG:<empresaId>:<codigo>:<AAAA-MM>`.

- [ ] **Step 1: teste**: `vencimentoDaObrigacao({ tipo: 'DIA_DO_MES_SEGUINTE', dia: 20 }, { ano: 2026, mes: 11 }, [])` devolve `'2026-12-18'` (20/12/2026 é domingo, antecipa para sexta); com `'2026-12-18'` em `diasNaoUteis` devolve `'2026-12-17'`; `{ tipo: 'DIAS_ANTES_DO_GOZO', dias: 30 }` com `gozoInicio: '2027-02-01'` (30 dias antes = sábado 2027-01-02) devolve `'2027-01-01'` e, com `'2027-01-01'` em `diasNaoUteis`, devolve `'2026-12-31'`. FAIL.
- [ ] **Step 2: implementar** a função pura (sem I/O) e o tipo.
- [ ] **Step 3: carga da tabela**: migration insere `TabelaLegal` `tipo = 'OBRIGACOES'` com as 3 obrigações da decisão 1 e `de = '2026-01-01'`; `ate = null`. e2e: retificação com `de` novo fecha a anterior (mesma mecânica de `tabelas.ts`).
- [ ] **Step 4: fonte**: uma pendência por empresa com FOLHA ligada e obrigação vencendo nos próximos 7 dias; sem FOLHA = nenhuma; competência já FECHADA não gera a do FGTS do mesmo mês.
- [ ] **Step: gate** — Run: `npx jest --runInBand src/folha/regras/obrigacoes.spec.ts`. Expected: verde; depois `npx tsc --noEmit -p tsconfig.build.json` limpo, `eslint` e `prettier --check` nos arquivos tocados.
- [ ] **Step: revisão** — revisor sonnet lê o diff (obrigatório se tocar dado de saúde, assinatura ou papel); 3 mutantes (um por vez, só o spec afetado), registrar mortos e sobreviventes.
- [ ] **Step: commit** — arquivos explícitos, Conventional Commits em português, `Co-Authored-By` no fim.



## Regras da máquina e do dono (REGRA NOVA do dono, 2026-12-16)
Testes em UM fuso só (o da máquina) e SOMENTE dos arquivos que você criou ou alterou (unit e e2e); NÃO rode e2e vizinhos nem suíte inteira; não rode UTC/Tóquio. nice -n 19 ionice -c3 taskset -c 0,1; NODE_OPTIONS=--max-old-space-size=1024; antes de cada lote pesado confira free -m e uptime (load > 3 ou memória disponível < 2 GB: espere 30 s). Jest --runInBand um arquivo por vez com sleep 3; build, lint e testes nunca juntos. e2e: obrigacoes.e2e-spec.ts (+ serial *-rls SÓ se você tocar em grants/RLS de tabela), Postgres descartável (docker run --rm --memory 384m --cpus 0.5, porta livre conferida com ss -ltn — use 55476 —, NUNCA tocar praxis-rh-dp na 5438 nem lixofortaleza-*; senhas dev públicas em docker/initdb/01-roles.sql; PRAXIS_RH_MASTER_KEY = openssl rand -hex 32; DATABASE_URL (praxis_rh_app) e DATABASE_URL_OWNER; prisma migrate deploy com a URL do owner; jest --config ./test/jest-e2e.json). Remover o contêiner no fim e confirmar a porta sem listener. tsc --noEmit -p tsconfig.build.json, eslint e prettier --check só nos arquivos tocados (não rode prisma format no schema inteiro). Clean Architecture/Clean Code/SOLID: regra em função pura em folha/regras/. 3 mutantes, um por vez, só o spec afetado (ex.: antecipa para dia útil POSTERIOR; fonte sem filtro de FOLHA; janela de 7 dias trocada por 8). NÃO commitar, NÃO mergear, NÃO pushar. Escreva .superpowers/sdd/conectores-11/relatorio.md curto: arquivos, números, mutantes, decisões fora do contrato, NÃO verificado. Português, caveman, curto.
