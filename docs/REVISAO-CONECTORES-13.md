# Revisão do item 13 dos conectores: documentos que vencem

**Data:** 2026-12-09. **Branch:** `feat/documentos-validade` (base `develop` 3dc3d28). **Executado por:** dev (haiku), em subagente. **Conferência independente do agente principal e revisão por sonnet: PENDENTES** (ver NÃO verificado).

## Commits

- `9842b51` feat(admissoes): validade do documento na conferência (migration, regras puras, conferência, grants).
- `eaf8879` feat(pessoas): documentos que vencem na lista e no perfil (serviço, rota, contagem no perfil).
- `06c4060` test(documentos): e2e de validade, lista e conferência.
- `c7b1700` test(admissoes): trava da conferência com FOR NO KEY UPDATE (fecha o mutante M24).
- Docs: contrato (`docs/CONTRATO-PESSOAS.md` seção 6), este relatório e handoff.

## Números verdes (2026-12-09)

Backend com `TZ=UTC` salvo indicação. Um arquivo por vez, `--runInBand`.

**Unitários novos e afetados:**
- `src/documentos/validade.spec.ts`: 17/17 em UTC, 17/17 em America/Sao_Paulo, 17/17 em Asia/Tokyo.
- `src/admissoes/conferencia.service.spec.ts`: 40/40 em UTC, 39/39 em SP e Tóquio (antes do teste de lock; SP e Tóquio rodaram sem ele).
- `src/pessoas/documentos-vencendo.service.spec.ts`: 11/11 em UTC, SP e Tóquio.
- `src/pessoas/dto.spec.ts`: 14/14 em UTC, SP e Tóquio.
- `src/pessoas/pessoas-cadastro.service.spec.ts`: 12/12 em UTC, SP e Tóquio.

**Specs já existentes de admissões e pessoas (todos os arquivos):** admissões 14 arquivos verdes; pessoas e documentos 17 arquivos verdes (inclui `documentos/tipo-arquivo`).

**E2E:**
- `test/documentos-validade.e2e-spec.ts`: 17/17. Repetido 15 vezes: 15/15 verdes (lotes de 5, pausa de 5 s). Verde também em SP e Tóquio.
- `test/grants.e2e-spec.ts`: 42/42.
- `test/conferencia.e2e-spec.ts`: 20/20.
- `test/admissoes.e2e-spec.ts`: 18/18.
- `test/pessoas.e2e-spec.ts`: 10/10.
- `test/pessoas-cadastro.e2e-spec.ts`: 27/27.
- `test/vinculos-alteracao.e2e-spec.ts`: 29/29.
- `test/empresas-perfil-contabil.e2e-spec.ts`: 29/29.
- RLS (config serial): `admissoes-rls` 17/17, `pessoas-rls` 12/12, `pessoas-vinculos-rls` 18/18.

**Unitários com relógio, repetidos 15 vezes:** `validade.spec` e `documentos-vencendo.service.spec`: 15/15 verdes.

**Qualidade:**
- ESLint (inclui Prettier) nos arquivos alterados: zero erros após `--fix` e um ajuste manual de tipagem no mock da spec.
- `tsc --noEmit -p tsconfig.build.json` (build de produção): sem erros.
- `prisma validate` e `prisma migrate diff` do zero (banco shadow em contêiner descartável): o diff tem 27 linhas, todas do drift herdado (FKs de `AdiantamentoFolha`, `FolhaLinha`, `FolhaVerba` e dois índices). Nenhuma linha de `DocumentoEnviado`.

**Migrations:** `20261214120000_documento_validade` aplicada no Postgres descartável (`postgres:16-alpine`, porta 5540, `--memory 384m --cpus 0.5`).

## Mutantes

Um por vez, só os specs afetados. Cada arquivo restaurado com `git checkout` após o teste. Árvore limpa entre mutantes.

Total: 24 mutantes. **Mortos: 22. Equivalentes: 2. Sobreviventes: 0** (um sobrevivente inicial, M24, morto após teste novo).

| ID | Mutação | Resultado | Quem matou |
|---|---|---|---|
| M01 | fronteira `lte` -> `lt` (dia +N sai) | morto | unit DV, e2e |
| M02 | vencidos fora da lista | morto | unit DV, e2e |
| M03 | sem filtro de vínculo ativo (desligado entra) | morto | unit DV, e2e |
| M04 | sem `escritorioId` no where da lista | morto | unit DV |
| M05 | ordenação invertida | morto | unit DV, e2e |
| M06 | sem teto (take) | morto | unit DV |
| M07 | `truncado` fixo em falso | morto | unit DV |
| M08 | sem regra "anterior ao envio" | morto | unit VAL, unit CONF, e2e |
| M09 | sem 422 "documento sem arquivo" | morto | unit CONF, e2e |
| M10 | "hoje" em UTC em vez de São Paulo | morto | unit VAL (virada) |
| M11 | rota `vencendo` depois de `:id` | morto | e2e (5 falhas) |
| M12 | perfil sem `documentosVencimento` | morto | e2e |
| M13 | conferência sem auditoria `ALTEROU` | morto | unit CONF |
| M14 | `null` não limpa a validade | morto | unit CONF, e2e |
| M15 | `dias` aceita 366 | morto | unit DTO |
| M16 | `dias` aceita 0 | morto | unit DTO |
| M17 | fronteira `VENCE_HOJE` deslocada 1 dia | morto | unit VAL |
| M18 | limite de 21 anos | morto | unit VAL |
| M19 | sem clamp de 29/02 | morto | unit VAL |
| M20 | sem `@Papeis` na rota | **equivalente** | e2e não mata: o enum `Papel` só tem ADMIN e ANALISTA |
| M21 | papel só ADMIN (ANALISTA deveria dar 403) | morto | e2e |
| M22 | recibo sem validade relida | morto | e2e |
| M23 | DTO sem checagem de dia civil | **equivalente** | o serviço valida e devolve a mesma 400 |
| M24 | lock `FOR NO KEY UPDATE` removido | morto (após teste novo) | unit CONF (teste novo do SQL da trava) |

Sobrevivente inicial M24: o e2e de concorrência não distingue lock de guarda. A guarda do `updateMany` (status nas origens) impede o duplo aprovar, então a corrida real não é provada só pelo e2e. Teste novo olha o SQL da trava. Commit `c7b1700`.

## Decisões de produto (para o dono)

- **D2 (recomendada): vencidos entram na lista.** São o mais urgente. Confirmar.
- **D3: `aVencer30` inclui o que vence hoje.** Confirmar.
- **D4: documento ILEGIVEL também aceita validade** (mesma rota). Sem ação nova na auditoria.

## Desvios do plano

- Conferência: além de `aprovar`, `ilegivel` aceita corpo com validade (mesma rota de conferência, mesmo código). Registrado no contrato.
- Auditoria: reaproveitei `ALTEROU` em `Admissao` (sem valor). Não criei ação nova.
- Perfil: contagem só dos vínculos ativos da pessoa, igual à lista.
- Testes de RLS e isolamento: o e2e usa o papel do app e checa outro escritório.
- Build: pedido `nest build` foi substituído por `tsc --noEmit` com o `tsconfig.build.json` (mesmo escopo de compilação, sem gerar `dist`).

## NÃO verificado

- **Revisão por sonnet: não feita.** O fluxo pede revisor separado para item de dado clínico. Pendente.
- **Conferência independente do agente principal: não feita.** Pendente.
- **Teto de 200 itens: só unitário.** Não houve e2e com mais de 200 documentos.
- **Corrida de lock: só teste de SQL.** Não há teste de corrida real entre duas transações do lock.
- **Fusos no e2e:** SP e Tóquio rodaram (17/17 cada). Fusos da suíte completa não rodaram.
- **Suíte completa do backend: não rodada.** Rodei só os specs e e2e afetados e os vizinhos.
- **Frontend:** não tocado.
- **Item 18 (motor de pendências):** não implementado. O serviço `DocumentosVencendoService.listar` está pronto para consumo.
- **Remoto:** sem `git fetch` e sem push. Não sei o estado da branch no remoto.
- **Limite do pedido de 30 repetições:** rodei 15 (e2e e unit com relógio).
- **Máquina:** o Postgres de teste (`praxis-c13-e2e-5540`) segue de pé até o fim dos testes. Será removido no fechamento.


## Rodada 2 (fixes da revisão sonnet + rota de validade)

**Data:** 2026-12-09. **Executado por:** dev (haiku). **Decisão do dono:** opção A (rota própria de validade, ALTO 2). **Revisão sonnet da rodada 2 e conferência do agente principal: PENDENTES.**

### O que mudou

- **ALTO 1 (integridade):** o reenvio (`DocumentosService.substituir`) grava `validade: null`. A lista (`/pessoas/vencendo`) e a contagem do perfil consideram so `status = APROVADO`.
- **ALTO 2 (rota nova, decisao do dono):** `PATCH /admissoes/:id/documentos/:docId/validade`, corpo `{ validade: 'AAAA-MM-DD' | null }`. Regras e lock descritos no contrato, secao 6.
- **Medio:** indice parcial `DocumentoEnviado_validade_parcial_idx (escritorioId, validade) WHERE validade IS NOT NULL` na migration 20261214120000 (ainda nao mergeada; editada em vez de criar migration nova).
- **Baixo:** `count` e `findMany` sequenciais em `DocumentosVencendoService.listar`; teto de 200 testado e2e; S5 (desligamento hoje = vinculo ativo) e S6 (duas pessoas) testados; `dias` com `1e2`, `' 30'`, `'007'` e array testados; metadata de papeis testada na rota de vencendo e na rota nova; M23 (`@Matches` da conferencia) morto pelo teste de formato; regras de guarda e limitacoes no contrato.

### Mutantes da rodada 2

Um por vez, so os arquivos afetados (e2e `documentos-validade` + unitarios). Cada mutante foi restaurado apos o teste (sem `git checkout`).

| Id | Mutante | e2e (35) | Unitario | Resultado |
|---|---|---|---|---|
| R1 | sem bloqueio de CANCELADA | 1 falha | 1 falha (conferencia) | morto |
| R2 | aceita documento nao APROVADO | 1 falha | - | morto |
| R3 | chama `recalcularEstado` na rota | 35 verdes | 3 falhas (status nao muda) | morto pelo unitario; e2e nao distingue |
| R4 | sem lock `FOR NO KEY UPDATE` (leitura simples) | 35 verdes | 1 falha (SQL do lock) | morto pelo unitario; e2e nao distingue (dois PATCH dao 200 mesmo sem lock) |
| R5 | audita e grava mesmo valor | 1 falha (contagem de ALTEROU) | - | morto |
| R6 | sem validacao de envio (`new Date(0)`) | 2 falhas | 1 falha | morto |
| R7 | UPDATE da validade sem `escritorioId` | 35 verdes | 35 verdes na 1a rodada; 1 falha com o teste novo de escopo | morto apos teste novo (RLS protegia, mas o filtro e contrato) |
| R8 | rota ausente / engolida (path trocado) | 11 falhas | - | morto |
| R9 | sem `@Papeis` na rota | 35 verdes | 1 falha (metadata) | morto pelo unitario; e2e equivalente (enum so tem ADMIN e ANALISTA) |
| R10 | DTO sem `ValidateIf` (null recusado) | 2 falhas | - | morto |
| S1 | reenvio sem zerar validade | 1 falha | 1 falha (documentos.service.spec) | morto |
| S2 | lista e contagem sem filtro de status | 1 falha | 2 falhas (vencendo.service.spec) | morto |

**Sobreviventes no e2e, mortos no unitario:** R3, R4, R9 (ver tabela). **Equivalentes:** nenhum nesta rodada. R9 e equivalente no e2e porque o enum `Papel` so tem ADMIN e ANALISTA; o teste de metadata e que o mata.

### Indice parcial (EXPLAIN)

Base descartavel (Postgres 16, container `--memory 384m --cpus 0.5`), 2000 documentos sinteticos (1586 com validade), 400 admissoes. Query da lista (`escritorioId`, `status`, `validade <= hoje+30`, `ORDER BY validade, id LIMIT 200`):
- Planner padrao: `Bitmap Index Scan on "DocumentoEnviado_validade_parcial_idx"`, 260 linhas, execucao 0,4 ms. **Indice usado.**
- Com `enable_seqscan = off`: mesmo plano. Com 2000 linhas a diferenca nao e decisiva; a prova de uso e o plano padrao.
- A contagem (`count`) do perfil usa o mesmo indice.
- Volume de producao nao testado.

### Numeros verdes (2026-12-09)

- Unitarios nos 3 fusos (UTC, America/Sao_Paulo, Asia/Tokyo), um arquivo por vez: documentos.service 2/2, validade 17/17, vencendo 12/12, pessoas dto 17/17, pessoas.controller 1/1, admissoes dto 10/10, conferencia 45/45, admissoes.controller 11/11 em cada fuso.
- e2e novo `documentos-validade`: 35/35 (TZ=UTC). **Repeticao 15x: 15/15 verdes**, lotes de 5 com pausa.
- e2e nao-RLS (TZ=UTC): grants 42/42, conferencia 20/20, admissoes 18/18, pessoas 10/10, pessoas-cadastro 27/27, exportacao 25/25.
- e2e RLS (config serial): admissoes-rls 17/17, pessoas-rls 12/12, pessoas-vinculos-rls 18/18, rls 13/13.
- eslint nos arquivos tocados: limpo. prettier --check: limpo. `tsc --noEmit -p tsconfig.build.json`: limpo.
- Contêiner descartavel removido; porta 5540 sem listener (confirmado com `ss -ltn`).

### NAO verificado (rodada 2)

- Revisao sonnet da rodada 2: pendente. Conferencia independente do agente principal: pendente.
- Suite completa do backend: nao rodada. Rodaram os arquivos afetados, os e2e listados acima e a RLS serial.
- `graphify update .`: nao rodado (regra do coordenador: so com checagem; `graphify-out/` nao foi criado nem commitado).
- Remoto: nao verificado (sem `git fetch`, nada enviado).
- Volume real de producao no EXPLAIN (so 2000 sinteticos).
- Lock sem teste e2e que o distinga (R4 so morre pelo unitario de SQL). Concorrencia e2e (dois PATCH) passa tambem sem lock, porque o UPDATE e idempotente.
