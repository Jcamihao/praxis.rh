# Conectores onda 2: obrigações, custo no Início, drill-down e aviso trabalhado (itens 11, 12, 3, 8b) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fechar os itens da onda 2 que ainda estão abertos, em backend: calendário de obrigações como dado, indicadores de custo no Início, origens por verba do holerite e dias do aviso trabalhado na consolidação.

**Architecture:** Reuso da mecânica "regra como dado" (`TabelaLegal`), do motor de pendências (`FontePendencia`) e das funções puras de `folha/regras`. Uma tabela nova apenas se o item pedir (só o drill-down altera `FolhaVerba`).

**Tech Stack:** NestJS 11, Prisma (Postgres 16, RLS), Jest, TypeScript. Sem tela (spec §1).

**Spec:** `docs/superpowers/specs/2026-12-07-conectores-backend-design.md`. Estado conferido no código em 2026-12-16 (worktree `praxis-wt-develop`); onde o spec diverge do código, vale o código e a divergência está escrita.

## Global Constraints

- Backend primeiro, **nenhuma tela** (spec §1). Cada item é demanda própria: branch `feat/<nome>` a partir da `develop`, nunca em lote (spec §7).
- Sem flag nova: itens da folha só existem com `FOLHA` ligada, via `ModulosService.estaAtivo` (spec §2).
- Dinheiro em centavos inteiros; a folha nunca movimenta dinheiro (`docs/planos/folha.md`).
- Dado pessoal sensível cifrado com AAD `tabela|coluna|id|escritorioId`; `escritorioId` sempre do token, nunca do corpo; RLS e auditoria como no resto do repo.
- Gravação devolve recibo; resultado desconhecido nunca repete; falha em etapa auxiliar depois do commit não desfaz o sucesso.
- Migration nova: `backend/prisma/migrations/<AAAAMMDDHHMMSS>_<nome>/migration.sql`, com GRANT/RLS iguais às tabelas vizinhas; deploy só com backup.
- Máquina leve: `nice -n 19 ionice -c3 taskset -c 0,1`, `NODE_OPTIONS=--max-old-space-size=1024`, Jest `--runInBand` um arquivo por vez; e2e só dos arquivos tocados em contêiner descartável (`--memory 384m --cpus 0.5`, porta livre conferida, nunca tocar `praxis-rh-dp` na 5438).
- Testes de data rodam em `TZ=UTC`, `America/Sao_Paulo` e `Asia/Tokyo`.
- Código novo segue Clean Architecture, Clean Code e SOLID; regra de negócio em função pura em `regras/`, serviço só orquestra.

## Estado real do código (conferido)

- **Item 11:** nada existe. A mecânica "regra como dado" já existe: `TabelaLegal` (`tipo`, `de`, `ate`, `parametros Json`, retificação entra com vigência nova) e `TabelaPrazoAfastamento` / `TabelaPeriodicidade` do DP. O calendário reusa `TabelaLegal` com `tipo = 'OBRIGACOES'`: **sem tabela nova**.
- **Item 12:** `folha/custos.service.ts` já entrega o custo **anual** da empresa (folhas FECHADAS, FGTS, CPP, RAT). Falta o recorte do Início: HE do mês em reais, absenteísmo e rotatividade. Códigos de verba de HE: `HE50`, `HE100`, `DSR_HE` (`folha/regras/verbas.ts`).
- **Item 3:** `FolhaVerba` guarda `codigo, evento, valor, base, tratamento` e **nenhuma origem**. O snapshot do consolidado guarda totais, não os dias.
- **Item 8b:** `AvisoPrevio` (8a) existe com `tipo` (TRABALHADO ou INDENIZADO), `inicio`, `fim` e `reducao` (NENHUMA, DUAS_HORAS_POR_DIA, SETE_DIAS_CORRIDOS). A consolidação não o lê.
- **Item 15:** o backend (`GET /pessoas/:id/panorama`) já está integrado; a tela é projeto próprio. A parte "holerites" do panorama depende do item 3.

## Decisões do dono (APROVADAS em 2026-12-16: dono aceitou todas as recomendações; as de regra legal ainda precisam de validação do contador antes de ir para produção)

1. **Item 11, quais obrigações e datas** (bloqueia a Task 1): recomendo começar com FGTS (dia 20), DCTFWeb (dia 15) e aviso de férias (30 dias antes do gozo); **as datas valem só depois de conferidas com o contador** e a tabela é dado, não código. Homologação sindical depende de convenção: fora da primeira versão.
2. **Item 12, quem vê dinheiro no Início** (Task 2): recomendo só ADMIN; ANALISTA recebe `custo: null`.
3. **Item 8b, aviso com redução de 2h por dia:** recomendo tratar como redução da jornada exigida do dia (a pessoa não faz extra nem falta por essas 2 horas) e, no aviso de 7 dias corridos, os 7 últimos dias do aviso como ausência remunerada. Validar com o contador.

## Review Focus

- Empresa sem nenhuma competência fechada não pode dividir por zero em absenteísmo e rotatividade: devolve `null` no indicador, não `NaN`.
- O drill-down nunca expõe origem de outro vínculo ou de outro escritório (o link sempre carrega `vinculoId` do mesmo escritório; RLS).
- Aviso trabalhado que atravessa a virada do mês entra só com os dias do mês consolidado; aviso sem `fim` válido não derruba a consolidação.
- Retificar a tabela de obrigações com vigência nova não muda a pendência já resolvida e não duplica a pendência aberta.
- Linhas já calculadas e fechadas (sem `origens`) continuam legíveis: `origens` ausente = lista vazia.

---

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

### Task 2: Item 12, custo e indicadores no Início

**Files:**
- Create: `backend/src/folha/indicadores-folha.service.ts` (+ spec) e `backend/src/folha/regras/indicadores.ts` (+ spec, regras puras)
- Modify: `backend/src/inicio/inicio.service.ts` (campo `custo`), `backend/src/inicio/inicio.module.ts`
- Test: `backend/src/folha/regras/indicadores.spec.ts`, `backend/test/inicio-custo.e2e-spec.ts`

**Interfaces:**
- Produces: `heDoMesCentavos(verbas: { codigo: string; valor: number }[]): number` (soma `HE50`, `HE100` e `DSR_HE`); `absenteismoBps(faltas: number, diasUteis: number, vinculos: number): number | null` (null se o divisor é 0); `rotatividade12mBps(desligados: number, ativosInicio: number, ativosFim: number): number | null` (média dos ativos; null se 0); `GET /inicio` ganha `custo: { competencia: { ano: number; mes: number }; heCentavos: number; absenteismoBps: number | null; rotatividade12mBps: number | null } | null` (null sem FOLHA ou para ANALISTA).

- [ ] **Step 1: testes puros**: `heDoMesCentavos([{codigo:'HE50',valor:1000},{codigo:'HE100',valor:500},{codigo:'SALARIO_BASE',valor:90000}])` = 1500; `absenteismoBps(22, 220, 10)` = 100 (22 faltas em 2.200 dias úteis = 1%); `absenteismoBps(1, 0, 0)` = null; `rotatividade12mBps(6, 40, 50)` = 1333 (6/45); `rotatividade12mBps(1, 0, 0)` = null. FAIL.
- [ ] **Step 2: implementar** as 3 funções puras (inteiros em bps, arredondamento por `arredondarFracao` de `valores.ts`).
- [ ] **Step 3: serviço**: usa a última competência CALCULADA ou FECHADA; faltas e dias úteis vêm do snapshot; desligamentos vêm de `Vinculo.dataDesligamento` nos últimos 12 meses. Spec com 2 empresas e uma sem competência.
- [ ] **Step 4: e2e**: ADMIN vê `custo`; ANALISTA recebe `custo: null`; sem FOLHA `custo: null`.
- [ ] **Step: gate** — Run: `npx jest --runInBand src/folha/regras/indicadores.spec.ts`. Expected: verde; depois `npx tsc --noEmit -p tsconfig.build.json` limpo, `eslint` e `prettier --check` nos arquivos tocados.
- [ ] **Step: revisão** — revisor sonnet lê o diff (obrigatório se tocar dado de saúde, assinatura ou papel); 3 mutantes (um por vez, só o spec afetado), registrar mortos e sobreviventes.
- [ ] **Step: commit** — arquivos explícitos, Conventional Commits em português, `Co-Authored-By` no fim.

### Task 3: Item 3, drill-down do holerite

**Files:**
- Modify: `backend/prisma/schema.prisma` (`FolhaVerba.origens Json?`) e migration `..._verba_origens`
- Create: `backend/src/folha/regras/origens-verba.ts` (+ spec)
- Modify: `backend/src/folha/regras/entrada.ts` (`SnapshotConsolidado.diasComHe: string[]`, máximo 31, ausente = `[]`) e `consolidacao-ponto.ts` (preencher), `backend/src/folha/calculo.service.ts` (gravar `origens` em `substituir`), `backend/src/folha/holerite-mapa.ts` (expor)
- Test: `origens-verba.spec.ts`, `backend/test/folha-origens.e2e-spec.ts`

**Interfaces:**
- Produces: `type OrigemVerba = { tipo: 'PONTO_DIA' | 'AUSENCIA' | 'AFASTAMENTO'; vinculoId: string; dia?: string; id?: string }`; `origensDaVerba(codigo: CodigoVerba, snapshot: SnapshotConsolidado, ausencias: readonly { id: string; inicio: string; fim: string }[], vinculoId: string): OrigemVerba[]`; o holerite devolve `origens` por verba (lista vazia quando ausente).

- [ ] **Step 1: teste**: `HE50` com `diasComHe: ['2026-11-03','2026-11-04']` devolve duas origens `PONTO_DIA` com `dia` e `vinculoId`; `FERIAS` com uma ausência devolve `AUSENCIA` com `id`; `SALARIO_BASE` devolve `[]`; verba sem regra devolve `[]`. FAIL.
- [ ] **Step 2: implementar** `origensDaVerba` (puro) e `diasComHe` no consolidado; snapshot antigo sem o campo vale `[]`.
- [ ] **Step 3: e2e**: calcular uma competência com HE e conferir `origens` no holerite; holerite de linha fechada antes da migration devolve `origens: []` (sem erro).
- [ ] **Step: gate** — Run: `npx jest --runInBand src/folha/regras/origens-verba.spec.ts`. Expected: verde; depois `npx tsc --noEmit -p tsconfig.build.json` limpo, `eslint` e `prettier --check` nos arquivos tocados.
- [ ] **Step: revisão** — revisor sonnet lê o diff (obrigatório se tocar dado de saúde, assinatura ou papel); 3 mutantes (um por vez, só o spec afetado), registrar mortos e sobreviventes.
- [ ] **Step: commit** — arquivos explícitos, Conventional Commits em português, `Co-Authored-By` no fim.

### Task 4: Item 8b, dias do aviso trabalhado na consolidação

**Files:**
- Create: `backend/src/folha/regras/aviso-trabalhado.ts` (+ spec)
- Modify: `backend/src/folha/competencias.service.ts` (`lerPeriodo` carrega o `AvisoPrevio` do vínculo), `backend/src/folha/regras/consolidacao-ponto.ts`
- Test: `aviso-trabalhado.spec.ts`, `backend/test/folha-aviso-trabalhado.e2e-spec.ts`

**Interfaces:**
- Consumes: `AvisoPrevio` (`tipo`, `inicio`, `fim`, `reducao`), `ehDiaDeTrabalho` de `ponto/regras/calendario.ts`.
- Produces: `efeitoDoAviso(aviso: { tipo: string; inicio: string; fim: string; reducao: string }, dia: string): { reducaoJornadaMin: number; diaAbonado: boolean }` (DUAS_HORAS_POR_DIA: `reducaoJornadaMin = 120` nos dias do aviso; SETE_DIAS_CORRIDOS: `diaAbonado = true` nos 7 últimos dias; INDENIZADO ou NENHUMA: zeros).

- [ ] **Step 1: teste**: aviso `TRABALHADO` 2026-11-01 a 2026-11-30 com `DUAS_HORAS_POR_DIA`: dia `'2026-11-10'` devolve `{120, false}`; dia `'2026-12-01'` devolve `{0, false}`; `SETE_DIAS_CORRIDOS`: `'2026-11-24'` devolve `{0, true}` e `'2026-11-23'` devolve `{0, false}`; `INDENIZADO` devolve zeros. FAIL.
- [ ] **Step 2: implementar** a função pura.
- [ ] **Step 3: ligar** em `consolidarPonto`: o dia abonado não conta como falta nem como dia útil não trabalhado; a redução diminui a jornada exigida do dia (menos atraso, menos extra). Regressão: sem aviso o snapshot é idêntico ao de hoje (specs de `consolidacao-ponto` inalterados).
- [ ] **Step 4: e2e**: vínculo com aviso de 7 dias corridos consolida sem faltas injustificadas nesses dias; vínculo sem aviso = igual ao de hoje.
- [ ] **Step: gate** — Run: `npx jest --runInBand src/folha/regras/aviso-trabalhado.spec.ts`. Expected: verde; depois `npx tsc --noEmit -p tsconfig.build.json` limpo, `eslint` e `prettier --check` nos arquivos tocados.
- [ ] **Step: revisão** — revisor sonnet lê o diff (obrigatório se tocar dado de saúde, assinatura ou papel); 3 mutantes (um por vez, só o spec afetado), registrar mortos e sobreviventes.
- [ ] **Step: commit** — arquivos explícitos, Conventional Commits em português, `Co-Authored-By` no fim.

## Self-review

- Cobertura do spec §5: 11 (Task 1), 12 (Task 2), 3 (Task 3), 8b (Task 4); 15 só backend (feito), tela é projeto próprio. Divergência: o calendário reusa `TabelaLegal` em vez de tabela nova.
- Ordem: independentes entre si; a Task 3 deve vir antes de mostrar holerites no panorama. A Task 4 compartilha `consolidacao-ponto.ts` com a Task 1 da onda 1: não rodar as duas ao mesmo tempo.
- Datas das obrigações e a regra de redução do aviso são regra legal: só valem depois do contador.
