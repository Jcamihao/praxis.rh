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
