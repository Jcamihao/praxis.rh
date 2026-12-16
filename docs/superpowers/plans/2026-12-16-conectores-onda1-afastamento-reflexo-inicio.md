# Conectores onda 1: afastamento, reflexo e Início (itens 6, 7, 10) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fechar os itens 6, 7 e 10 da onda 1: Folha enxergando o Afastamento do DP, estimativa de reflexo do pedido de ausência e folha por empresa no Início.

**Architecture:** Reuso do que já existe: o cindimento por afastamento de `CompetenciasService.fontesDeAfastamento`, as funções puras de `folha/regras` e o motor de pendências (`FontePendencia`). Nenhuma tabela nova.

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

- **Item 6:** o spec previa o objeto `AfastamentoInss`. O código já tem: (a) a Folha cinde o mês por categoria da espécie da `Ausencia` tipo LICENCA (`CompetenciasService.fontesDeAfastamento`, decifra `especie` e auditoria `LEU`); (b) a origem `ATESTADO_SOMA` ("atestados somam N dias: registre o afastamento"); (c) o DP tem a tabela `Afastamento` (espécie cifrada, prorrogações). **Lacuna real:** a Folha lê só `Ausencia`; um `Afastamento` registrado direto no DP (sem `ausenciaOrigemId`) **não chega** ao cindimento. Por isso a Task 1 liga a Folha ao `Afastamento` e **não cria tabela nova**.
- **Item 7:** não existe nada. As verbas de ausência são puras (`verbasDeAusencias` em `folha/regras/proventos-ausencias.ts`) e `comporLinha` (`regras/deducoes.ts`) é puro; `CalculoService.prepararLinha` é privado e monta a entrada do motor.
- **Item 10:** `InicioService.inicio` só conhece PONTO e FERIAS; sem campo de folha. Estados da competência: ABERTA, CONSOLIDADA, CALCULADA, FECHADA.

## Decisões do dono (APROVADAS em 2026-12-16: dono aceitou todas as recomendações; as de regra legal ainda precisam de validação do contador antes de ir para produção)

1. **Item 6, fonte quando há os dois (Ausencia LICENCA e Afastamento do DP)** (bloqueia a Task 1): recomendo o `Afastamento` do DP como fonte e a `Ausencia` só quando não houver `Afastamento` derivado dela (dedupe por `ausenciaOrigemId`).
2. **Item 10, quando a competência vira "atrasada"** (Task 3): recomendo pendência a partir do 5º dia útil do mês seguinte (CLT art. 459, §1º), usando os dias não úteis do escritório (`diasNaoUteisDoEscritorio`); validar a regra com o contador.
3. **Item 7, quem vê o reflexo:** recomendo ADMIN e ANALISTA (os mesmos que aprovam o pedido) e a resposta só com **diferenças em centavos**, nunca o salário.

## Review Focus

- Afastamento do DP aberto (`fim = null`) corta o mês até o fim da competência, sem estourar o teto de 30 dias do mês comercial.
- A mesma licença vinda por `Ausencia` e por `Afastamento` não conta duas vezes (dedupe).
- A estimativa de reflexo nunca grava, nunca devolve salário e falha de forma legível sem mestre de folha ou sem competência.
- `GET /inicio` sem FOLHA ligada continua devolvendo `folha: null` e **não** consulta competências; campo novo não quebra o front atual (campo extra no JSON).
- A pendência de competência atrasada some quando a competência é FECHADA e não repete por empresa já fechada.

---

### Task 1: Item 6, a Folha enxerga o Afastamento do DP

**Files:**
- Modify: `backend/src/folha/competencias.service.ts` (`fontesDeAfastamento`, ~linhas 462 a 515)
- Modify: `backend/src/folha/regras/afastamentos.ts` só se o formato de entrada precisar de um campo de origem
- Test: `backend/src/folha/competencias.service.spec.ts` e `backend/test/folha-afastamento-dp.e2e-spec.ts`

**Interfaces:**
- Consumes: `aadDaEspecie` de `backend/src/dp/campos-afastamento.ts` (AAD do `Afastamento`; o de `ferias/campos.ts` é de outra tabela, não misturar), `categoriaDaEspecie` já usado no método.
- Produces: `fontesDeAfastamento` devolve as mesmas estruturas (`categorias`, `anteriores`) incluindo períodos de `Afastamento`; chave da categoria = id do `Afastamento`.

- [ ] **Step 1: teste**: vínculo com `Afastamento` do DP de 20 dias sem ausência de origem, espécie auxílio por incapacidade: o consolidado cinde o mês com 15 dias pagos pela empresa e o resto INSS (mesma expectativa de uma `Ausencia` LICENCA equivalente). FAIL.
- [ ] **Step 2: teste de dedupe**: `Afastamento` derivado de `Ausencia` (`ausenciaOrigemId` preenchido) e a própria `Ausencia` contam **uma vez**. FAIL.
- [ ] **Step 3: implementar** a leitura de `tx.afastamento.findMany` na janela já usada (período mais `DIAS_PRORROGACAO` antes), decifrando a espécie com o AAD do DP e registrando `LEU` `Afastamento` na auditoria; `fim = null` vira o último dia da competência.
- [ ] **Step 4: e2e**: consolidar competência com um `Afastamento` do DP e conferir o snapshot; módulo DP desligado = comportamento de hoje (só `Ausencia`).
- [ ] **Step: gate** — Run: `npx jest --runInBand src/folha/competencias.service.spec.ts`. Expected: verde; depois `npx tsc --noEmit -p tsconfig.build.json` limpo, `eslint` e `prettier --check` nos arquivos tocados.
- [ ] **Step: revisão** — revisor sonnet lê o diff (obrigatório se tocar dado de saúde, assinatura ou papel); 3 mutantes (um por vez, só o spec afetado), registrar mortos e sobreviventes.
- [ ] **Step: commit** — arquivos explícitos, Conventional Commits em português, `Co-Authored-By` no fim.

### Task 2: Item 7, estimativa de reflexo antes de aprovar

**Files:**
- Create: `backend/src/folha/estimativa-reflexo.service.ts` (+ spec) e `backend/src/folha/regras/estimativa-reflexo.ts` (+ spec, regra pura)
- Modify: `backend/src/folha/calculo.service.ts` (`prepararLinha` ganha parâmetro opcional `ausenciaHipotetica?: AusenciaHipotetica` e um método público `estimarLinha`), `backend/src/ferias/pedidos-ausencia.controller.ts` (nova rota), módulos de Férias e Folha (injeção sem ciclo; se houver ciclo, a rota fica em `FolhaController` com o mesmo caminho)
- Test: `backend/test/folha-estimativa-reflexo.e2e-spec.ts`

**Interfaces:**
- Produces: `POST /ausencias/pedidos/:id/estimativa-reflexo` devolvendo `{ competencias: { ano: number; mes: number; diasAfetados: number; deltaDsrCentavos: number; deltaVtCentavos: number; deltaInssCentavos: number }[]; avisos: string[] }`; função pura `diferencaDeLinhas(com: LinhaCalculada, sem: LinhaCalculada): { deltaDsrCentavos: number; deltaVtCentavos: number; deltaInssCentavos: number }`.

- [ ] **Step 1: teste da regra pura**: duas linhas calculadas à mão (salário 3.000,00; 2 dias de falta a mais) dão `deltaDsrCentavos` e `deltaInssCentavos` esperados, escritos no teste com os valores da tabela 2026; linhas iguais dão zeros. FAIL.
- [ ] **Step 2: implementar** `diferencaDeLinhas` (puro).
- [ ] **Step 3: e2e**: pedido PEDIDA de 2 dias de falta devolve `competencias[0].diasAfetados === 2` e deltas **não positivos** para DSR/VT; sem mestre = 422 "mestre de folha incompleto"; pedido de outro escritório = 404; **nenhuma** linha de folha, consolidação ou auditoria de escrita é criada (só `LEU`).
- [ ] **Step 4: implementar** `EstimativaReflexoService`: lê o pedido, monta a ausência hipotética, calcula a linha com e sem ela (sem persistir) para cada competência tocada. Competência FECHADA entra só como aviso "mês fechado: ajuste por estorno".
- [ ] **Step: gate** — Run: `npx jest --runInBand src/folha/regras/estimativa-reflexo.spec.ts`. Expected: verde; depois `npx tsc --noEmit -p tsconfig.build.json` limpo, `eslint` e `prettier --check` nos arquivos tocados.
- [ ] **Step: revisão** — revisor sonnet lê o diff (obrigatório se tocar dado de saúde, assinatura ou papel); 3 mutantes (um por vez, só o spec afetado), registrar mortos e sobreviventes.
- [ ] **Step: commit** — arquivos explícitos, Conventional Commits em português, `Co-Authored-By` no fim.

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

## Self-review

- Cobertura do spec §4: 6 (Task 1), 7 (Task 2), 10 (Task 3). Divergência: o item 6 não cria `AfastamentoInss` (o DP já tem `Afastamento`) e o "pedido de benefício" já é a origem `ATESTADO_SOMA`.
- Ordem: 1, 2 e 3 independentes. A Task 2 é a de maior risco (mexe no motor): fica por último na fila se houver pressa.
- Fora do plano: tela do reflexo e do Início.
