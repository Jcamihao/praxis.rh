# Conectores onda 1: Ponto para a Folha (itens 4, 5, 2, 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fechar os 4 itens da onda 1 que vivem entre o Ponto e a consolidação da Folha: teto de HE com pendência, leitura "como a folha vê", ajuste tardio sem reabrir folha fechada e destino das horas (banco x pagar).

**Architecture:** Tudo parte de `consolidarPonto` (`backend/src/folha/regras/consolidacao-ponto.ts`), que já calcula HE 50/100, minutos noturnos e saldo de banco por vínculo e grava o snapshot em `ConsolidacaoVinculo.dados`. Cada item acrescenta um campo ao snapshot (validado em `snapshotValido`, `backend/src/folha/regras/entrada.ts`) ou um endpoint de leitura; pendências novas entram como `FontePendencia` no motor de `PendenciaRegra`.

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

- **Item 4:** `MestreFolha.limiteHeMensalMinutos` já existe, mas **não é teto**: `dividirHorasExtras` usa o valor como limite da faixa de 50% (o que passa vira 100%). Teto (máximo de HE no mês) não existe, nem pendência ao estourar.
- **Item 5:** `horaNoturnaMinutos` (53), `adicionalNoturnoBps`, `noturnoDas/Ate` existem no mestre e `consolidarPonto` soma `minutosNoturnos`. Falta só o endpoint "como a folha vê" no mês do Ponto.
- **Item 2:** `ferias/ausencias.service.ts` (~linha 500) já bloqueia ausência em competência FECHADA (409). `ponto/marcacoes.service.ts` **não** consulta `CompetenciaFolha`: batida em mês fechado grava calada e some da folha. FECHADA é imutável; a correção posterior é `ESTORNO_FOLHA` na competência seguinte (comentário em `competencias.service.ts:fechar`).
- **Item 1:** o snapshot tem `bancoHorasMinutos` (saldo acumulado) e `minutosHe50/100`; não há registro do destino (compensada, a pagar, excedente) por competência.

## Decisões do dono (APROVADAS em 2026-12-16: dono aceitou todas as recomendações; as de regra legal ainda precisam de validação do contador antes de ir para produção)

1. **Item 4, teto x limite de 50%** (bloqueia a Task 1): recomendo coluna nova `MestreFolha.tetoHeMensalMinutos Int?`, separada do `limiteHeMensalMinutos` (que continua sendo a faixa de 50%).
2. **Item 1, destino padrão das horas excedentes** (bloqueia a Task 4): recomendo "a pagar" por padrão (comportamento de hoje) e banco só com `MestreFolha.usaBancoDeHoras Boolean @default(false)`; prazo legal de compensação fica para validar com o contador.
3. **Item 2, ajuste tardio** (Task 3): recomendo só **marcar** (flag + contagem no próximo consolidado) e deixar o dinheiro para o `ESTORNO_FOLHA` manual; estorno automático fica fora.

## Review Focus

- Vínculo sem mestre de folha (teto/banco ausentes) não pode quebrar a consolidação: usa o padrão e segue.
- Batida em dia de competência ABERTA, ou sem competência criada, continua gravando sem flag.
- Corrigir um lançamento (`PATCH /folha/consolidacoes/:id`) em snapshot antigo, sem os campos novos, não invalida o que já foi gravado.
- A pendência de teto some sozinha quando o consolidado é refeito abaixo do teto (o motor resolve o que sai da coleta).
- A leitura "como a folha vê" respeita escritório (RLS) e papel; vínculo de outra empresa = 404.

---

### Task 1: Item 4, teto mensal de HE e pendência ao estourar

**Files:**
- Modify: `backend/prisma/schema.prisma` (MestreFolha: `tetoHeMensalMinutos Int?`) e nova migration `..._mestre_teto_he`
- Modify: `backend/src/folha/mestre-dto.ts` (opcional, inteiro 0..44640), `backend/src/folha/mestres.service.ts`
- Modify: `backend/src/folha/regras/entrada.ts` (`SnapshotConsolidado.minutosHeAcimaDoTeto: number`, em `CAMPOS_MINUTOS`, zero em `snapshotZerado`) e `backend/src/folha/regras/consolidacao-ponto.ts`
- Create: `backend/src/lembretes/pendencias/fontes/fonte-teto-he.ts` (+ `.spec.ts`); registrar em `lembretes.module.ts` e adicionar `'FOLHA_TETO_HE'` a `ORIGENS_PENDENCIA` em `tipos.ts`
- Test: `backend/src/folha/regras/consolidacao-ponto.spec.ts` e o e2e do mestre (achar o nome com `ls backend/test | grep folha`)

**Interfaces:**
- Produces: `ParametrosConsolidacao.tetoHeMensalMinutos: number | null`; `SnapshotConsolidado.minutosHeAcimaDoTeto`; função pura `excedenteDoTeto(totalExtrasMin: number, teto: number | null): number` em `consolidacao-ponto.ts`; origem `FOLHA_TETO_HE` com chave `TETOHE:<vinculoId>:<ano>-<mm>`.

- [ ] **Step 1: teste da regra pura**: em `consolidacao-ponto.spec.ts`, `excedenteDoTeto(600, 480)` vale 120, `(480, 480)` vale 0, `(900, null)` vale 0, `(0, 0)` vale 0. Run: `npx jest --runInBand src/folha/regras/consolidacao-ponto.spec.ts`. Expected: FAIL (função inexistente).
- [ ] **Step 2: implementar `excedenteDoTeto`** e ligar em `consolidarPonto`: `snapshot.minutosHeAcimaDoTeto = excedenteDoTeto(extras, parametros.tetoHeMensalMinutos)`. O total de HE pago **não muda**: a regra só conta (decisão 1).
- [ ] **Step 3: teste de snapshot antigo**: `snapshotValido` aceita snapshot gravado sem `minutosHeAcimaDoTeto` (ausente = 0) e `aplicarCorrecao` aceita o campo como editável.
- [ ] **Step 4: migration, DTO e serviço**: coluna nullable, sem default; e2e: PUT de mestre com `tetoHeMensalMinutos: 2400` devolve o valor; `-1` e `50000` dão 400.
- [ ] **Step 5: `FonteTetoHe`**: coleta os snapshots das competências ABERTA e CONSOLIDADA com `minutosHeAcimaDoTeto > 0` (só com FOLHA ligada; teto de 200 itens e `completa=false` acima, como em `FonteMestreIncompleto`); título via `tituloDaPendencia`. Spec: sem FOLHA = nenhum candidato; com excedente = 1; excedente zerado = nenhum.
- [ ] **Step: gate** — Run: `npx jest --runInBand src/folha/regras/consolidacao-ponto.spec.ts`. Expected: verde; depois `npx tsc --noEmit -p tsconfig.build.json` limpo, `eslint` e `prettier --check` nos arquivos tocados.
- [ ] **Step: revisão** — revisor sonnet lê o diff (obrigatório se tocar dado de saúde, assinatura ou papel); 3 mutantes (um por vez, só o spec afetado), registrar mortos e sobreviventes.
- [ ] **Step: commit** — arquivos explícitos, Conventional Commits em português, `Co-Authored-By` no fim.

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

### Task 4: Item 1, destino das horas (compensadas, a pagar, excedentes)

**Files:**
- Modify: `backend/prisma/schema.prisma` (`MestreFolha.usaBancoDeHoras Boolean @default(false)`) e migration `..._mestre_banco`
- Create: `backend/src/folha/regras/destino-horas.ts` (+ spec): `destinoDasHoras(entrada): { compensadasMin: number; aPagarMin: number; excedentesMin: number }`
- Modify: `entrada.ts` (`horasCompensadasMinutos`, `horasExcedentesMinutos`), `consolidacao-ponto.ts`, `mestre-dto.ts`, `mestres.service.ts`
- Test: `destino-horas.spec.ts` e o e2e do mestre

**Interfaces:**
- Consumes: `excedenteDoTeto` (Task 1), `minutosHe50/100`, `bancoHorasMinutos`.
- Produces: invariante `compensadasMin + aPagarMin + excedentesMin === totalExtrasMin` (nenhum minuto some).

- [ ] **Step 1: testes da regra pura**: sem banco, `{ extras: 600, teto: 480, usaBanco: false }` devolve `{ 0, 480, 120 }`; com banco e saldo negativo de 200 compensa até 200 e paga o resto limitado ao teto; teto nulo: `excedentes = 0`; propriedade: a soma das três faixas é sempre `extras` (100 casos gerados). FAIL.
- [ ] **Step 2: implementar** `destinoDasHoras` (puro, sem I/O). Só começa com as decisões 1 e 2 respondidas.
- [ ] **Step 3: ligar no consolidado**: os campos novos entram no snapshot; `minutosHe50/100` **não mudam** (o cálculo da folha segue igual até o dono pedir). Regressão: os specs de `calculo.service` e `motor-*` continuam verdes sem alteração.
- [ ] **Step 4: e2e**: mestre com `usaBancoDeHoras: true` consolida com `horasCompensadasMinutos > 0`; sem a flag = 0.
- [ ] **Step: gate** — Run: `npx jest --runInBand src/folha/regras/destino-horas.spec.ts`. Expected: verde; depois `npx tsc --noEmit -p tsconfig.build.json` limpo, `eslint` e `prettier --check` nos arquivos tocados.
- [ ] **Step: revisão** — revisor sonnet lê o diff (obrigatório se tocar dado de saúde, assinatura ou papel); 3 mutantes (um por vez, só o spec afetado), registrar mortos e sobreviventes.
- [ ] **Step: commit** — arquivos explícitos, Conventional Commits em português, `Co-Authored-By` no fim.

## Self-review

- Cobertura do spec §4: 4 (Task 1), 5 (Task 2), 2 (Task 3), 1 (Task 4). Divergências: teto separado do limite de 50% (decisão 1); o item 5 já está quase todo no código.
- Ordem: Task 1 antes da 4 (usa `excedenteDoTeto`); 2 e 3 são independentes.
- Fora do plano: tela, estorno automático, DSR sobre HE (pendente no contrato da folha).
