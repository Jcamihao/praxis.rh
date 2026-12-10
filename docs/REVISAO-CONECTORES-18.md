# Revisão do item 18: lembretes por regra (pendências sugeridas)

Branch `feat/pendencias-regra` (worktree `praxis-conectores-18`). Escopo: motor `PendenciaRegra`, fonte de documentos que vencem, rotas de sugeridos (listar, aceitar, dispensar). Contrato: `docs/CONTRATO-LEMBRETES.md`, seção 8.

Verificado pelo dev (agente subagente haiku), em 2026-12-10. Conferência independente do agente principal: pendente.

## Números verdes

| Suíte | Resultado | Fusos / repetições |
|---|---|---|
| Unitários de `src/lembretes`, `src/pessoas`, `src/auditoria`, `src/modulos`, `src/inicio` (25 arquivos) | verdes | UTC, America/Sao_Paulo, Asia/Tokyo e padrão da máquina |
| `test/pendencias-regra.e2e-spec.ts` (novo) | 26/26 | 15 repetições em lotes de 5 (pausa de 5 s), 3 fusos |
| `test/pendencias-rls.e2e-spec.ts` (serial, novo) | 10/10 | uma vez |
| `test/grants.e2e-spec.ts` (53 com as asserções novas) | 53/53 | uma vez |
| E2E existentes: lembretes, lembretes-avisos, documentos-validade, boot, pessoas, vinculos-alteracao, auditoria, modulos | verdes (20, 6, 41, 2, 10, 29, 9, 21) | uma vez |
| RLS serial existentes: lembretes-rls, pessoas-rls, auditoria-rls, modulos-rls | verdes (9, 12, 4, 16) | uma vez |
| `nest build` | ok | – |
| eslint nos arquivos alterados | limpo | – |
| prettier nos arquivos alterados | limpo | – |
| `prisma validate` | válido | – |
| `prisma migrate diff` (banco com todas as migrations x schema) | sem diferença nas tabelas novas; só o drift herdado | – |

Banco de teste: container `postgres:16-alpine` descartável, porta 5560, `--memory 384m --cpus 0.5`. Migrations aplicadas com `prisma migrate deploy` em banco vazio.

## Mutantes

22 mutantes, um por vez, só o spec afetado (e o e2e quando a morte exigia ele). Arquivo do mutante restaurado depois de cada um; banco restaurado depois dos mutantes de banco.

| Id | Mutante | Morto por |
|---|---|---|
| M02 | aceitar sem lock | unit do service |
| M03 | aceitar sem checar estado | unit do service |
| M04 | dispensada volta (criar ignora existentes) | unit das regras |
| M05 | resolver também ACEITA (regra pura) | unit das regras |
| M06 | resolver também ACEITA (repositório) | unit do repositório |
| M07 | chave sem validade | unit da fonte |
| M08 | consulta sem escritorioId (repositório) | unit do repositório (o RLS também barraria no banco; só o unit prendeu) |
| M09 | sem checar módulo PESSOAS | unit da fonte |
| M10 | aceitar cria lembrete fora da transação | unit do service e e2e (falha injetada) |
| M11 | título sem truncar | unit das regras |
| M12 | rota `:id` engole `sugeridos` | e2e |
| M13 | listar sem sincronizar | unit do service |
| M14 | sincronizar sem resolver | unit do service |
| M15 | coleta incompleta resolve mesmo assim | unit do service |
| M16 | limite da lista 200 (era 100) | unit do service |
| M17 | grant UPDATE em `titulo` (banco) | grants e2e (2 asserções) |
| M18 | RLS desligada na tabela (banco) | RLS serial (5 falhas) |
| M19 | dispensar sem checar estado | unit do service |
| M20 | `skipDuplicates` removido | unit do repositório |
| M21 | fonte ignora o teto (completa sempre) | unit da fonte |
| M22 | sem ON CONFLICT (corrida real) | e2e de concorrência |
| M23 | grant DELETE na tabela (banco) | grants e2e |

- Mortos: 22. Sobreviventes: 0 no fim.
- M22 sobreviveu na primeira versão do e2e: a corrida de 5 leituras não acontecia de verdade (a janela era pequena). O teste foi reforçado: cada leitura espera depois de ler "nada existe", e aí a corrida acontece. Depois disso, M22 morreu no e2e.
- Equivalentes: nenhum identificado.

## Desvios do brief (com motivo)

1. **Título cifrado.** O brief pedia `titulo text`. Ele cita nome de pessoa, como o título do Lembrete, que o repo cifra (AAD próprio). Por isso cifrei. Sem CHECK de tamanho no banco, porque o valor gravado é o cifrado. O limite de 120 fica na API. **Decisão para o dono** (ver abaixo).
2. **`coletar` devolve `{ candidatos, completa }`** em vez de só a lista. Motivo: com o teto de 200 da listagem de documentos, resolver o que "não veio" resolveria pendências válidas. Com `completa = false` o motor cria, mas não resolve.
3. **Log do teto.** O repo não tinha padrão de log estruturado. Usei `Logger` do Nest com uma linha JSON (`evento` e `origem`, sem dado pessoal).
4. **Fonte no módulo de lembretes**, não no de pessoas. `PessoasModule` só passou a exportar `DocumentosVencendoService`. Sem ciclo de módulo (boot e2e confirmou).
5. **Auditoria.** Usei `ALTEROU` em `PendenciaRegra` (recurso novo no conjunto fechado) para aceitar e dispensar. Sem ação nova.

## NÃO verificado

- Suíte e2e completa do backend. Rodei os afetados e os de RLS serial que tocam as tabelas.
- Suíte unitária completa. Rodei os diretórios afetados.
- Frontend: nada alterado. A aba "sugeridos" não existe ainda.
- `prisma migrate diff` a partir do zero em banco shadow: fiz contra o banco migrado (mesmo resultado, porque o `migrate deploy` veio de zero).
- Concorrência com mais de duas escritas no aceite (testei 2 aceites e 5 leituras).
- Título desatualizado: a sugestão mantém o texto "vence em" depois que a data passa (limitação aceita, ver contrato).
- Carga: com muitos documentos vencendo (perto de 200), não medi tempo de resposta da sincronização.
- Graphify: não rodei. O repo não tem `graphify-out/` e o brief proibiu criar sem checar.
- Branch: `feat/pendencias-regra` está 6 commits atrás de `develop` (ver handoff). Não fiz merge nem rebase, por regra do brief.

## Decisões para o dono

1. Título cifrado (desvio 1): manter cifrado (recomendado, pelo padrão do Lembrete) ou texto puro como o brief?
2. Título fixo na criação: manter (recomendado, mais simples) ou atualizar "vence em" para "venceu em" na sincronização?
3. Auditoria com `ALTEROU` em `PendenciaRegra` (desvio 5): aceitar (recomendado) ou ação nova `ACEITOU`/`DISPENSOU`?

## Rodada 2 (2026-12-10)

Coordenador pediu correções da revisão sonnet. Decisões do dono: A1 opção A (409 ao apagar lembrete aceito), M1 opção A (RESOLVIDA reabre). Merge da develop (df152da) feito dentro da branch (`197ef4e`, sem conflito).

### Correções
- A2: migration renomeada para `20261215160000_pendencia_regra` (contrato, handoff e revisão atualizados). Commit `8a00dd3`.
- B: CHECK `chave <> ''` e CHECK SUGERIDA sem decisão/`resolvidoEm` (testes RLS). `count !== 1` nas decisões vira 409 (unit). Título corta por ponto de código (teste de emoji). Título do documento sem nome não tem espaço duplo (teste). `coletar` não recebe mais `hoje`: a fonte lê o relógio do próprio `DocumentosVencendoService`. Cache-Control `no-store` nos POST (e2e). Asserções fracas trocadas por valores exatos. Commit `9faf97e`.
- M2: linha ilegível sai da lista, conta em `ilegiveis`, log JSON sem dado pessoal (unit e e2e com ciphertext corrompido via owner). Commit `9faf97e` (motor) e `8a58730` (e2e).
- M3: consulta de existentes só traz chaves da coleta e SUGERIDA da origem (unit de mesmo resultado; e2e com 300 linhas históricas). Commit `9faf97e` e `8a58730`.
- M4: e2e confere `Auditoria` por alvo (`Lembrete:<id>`, `PendenciaRegra:<id>`): aceite = CRIOU Lembrete + ALTEROU PendenciaRegra; dispensa = ALTEROU PendenciaRegra; sem nome nem CPF. Commit `8a58730`.
- A1 (opção A): `LembretesService.excluir` consulta pendência ACEITA ligada e responde 409 explícito (sem capturar erro genérico). E2e prova 409 com lembrete e pendência intactos; lembrete comum apaga (204). Commits `ff1ffcb`, `759456e`.
- M1 (opção A): `sincronizar` devolve `reabrir`; RESOLVIDA com chave de volta vira SUGERIDA, limpando `resolvidoEm`. ACEITA e DISPENSADA ficam fixas. E2e: desligar/religar PESSOAS reabre o mesmo id; validade A-B-A reabre A; ACEITA/DISPENSADA não reabrem. Commits `9376090`, `759456e`.

### Mutantes da rodada 2 (um por vez, só o arquivo afetado; todos restaurados)
| Mutante | Teste que matou | Resultado |
|---|---|---|
| ignorar count do UPDATE | unit service (409) | morto |
| resolver sem filtro SUGERIDA | unit repo | morto |
| título cifrado no recibo | unit service | morto |
| aceite sem decididoPorId | unit repo | morto |
| truncar título por UTF-16 (emoji) | unit regras | morto |
| linha ilegível derrubando a lista | unit service | morto |
| M1: reabrir também ACEITA | unit regras (3 testes) | morto (e2e não rodado para este) |
| M1: reabrir sem limpar resolvidoEm | unit repo; e2e (CHECK 23514) | morto nos dois |
| M1: não reabrir | unit service; e2e (2 falhas) | morto nos dois |

Sobreviventes: 0. Equivalentes: 0.

### Números verdes (2026-12-10)
- Unit: 31 arquivos de regressão (pessoas, lembretes, modulos, auditoria, documentos, configuração) e os 4 de pendências verdes. Nos fusos UTC, America/Sao_Paulo e Asia/Tokyo: 21 execuções verdes (7 arquivos com lógica de data).
- E2e `pendencias-regra`: 36/36; 15 repetições em lotes de 5 verdes; UTC, São Paulo e Tóquio verdes.
- E2e de regressão: auditoria, boot, configuração de lembretes, documentos-validade (41), folha-modulo, lembretes-avisos, lembretes (20), modulos, pessoas-cadastro, pessoas, grants (53), e RLS serial (auditoria, lembretes, modulos, pessoas, vínculos, pendências 12/12): todos verdes.
- Build `nest build`, eslint dos arquivos tocados e prettier limpos. `prisma validate` e `migrate deploy` na migration renomeada ok.

### NÃO verificado
- `graphify update .` não rodado (coordenador pediu para não criar graphify-out/).
- Suíte completa do backend não rodada: só os afetados e a regressão acima.
- Fusos: só os unitários listados e o e2e de pendências.
- `tsc --noEmit` mostra erros em arquivos que esta branch não toca (folha, pessoas-cadastro, publico-rls, vinculos-alteracao, pedidos-ausencia) e em `lembretes.service.spec.ts` linha 541 (`usuarioComEmail(undefined, null)`, já presente na develop). Não corrigidos: fora do escopo.
- Remoto não conferido (sem `git fetch`); nada enviado.
- Mutante "reabrir também ACEITA" não passou pelo e2e.

### Decisões do dono (registradas)
- A1: opção A implementada (409).
- M1: opção A implementada (reabre).
- Título cifrado e título fixo na criação: aceitos.
- Auditoria `ALTEROU` em `PendenciaRegra`: aceita.
