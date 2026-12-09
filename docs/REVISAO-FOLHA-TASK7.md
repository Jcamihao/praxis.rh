# Revisão — task 7 (deduções)

Data 2026-12-09. Branch `feat/folha-deducoes`, base `develop` 5c023f4, worktree `praxis-folha-task7`. Executor original: Codex (2026-12-07, parcial, não commitado). Ajuste e revisão: dev (haiku) a pedido do dono, sem push.

**Revisão sonnet independente: NÃO feita neste ciclo.** Conferência do agente principal: pendente.

## Decisões do dono (2026-12-09) aplicadas

1. **VT manual removido** do escopo: schema, migration `20261211050000_mestre_deducoes` (ainda não commitada, reescrita), DTO, service, motor e testes. Desconto de VT = menor entre custo e 6% do salário-base, proporcional aos dias sem falta injustificada.
2. **Pensão reduz a base do IRRF.** Fixo ou percentual sobre (base INSS − INSS). Golden tests: fixo, percentual com dependentes, pensão que zera a base. Aviso de validação com contador em `docs/CONTRATO-FOLHA.md` (seção 10-A). O campo continua `pencao`: é o nome real do mestre (schema, DTO, contrato e e2e). Não renomeei coluna.
3. **Falta em mês com reajuste** segue bloqueada, com mensagem nova e estável: `falta em mes com reajuste exige as datas das faltas`. Teste incluído.
4. **Líquido negativo** não lança erro: linha com valor real e aviso `liquido negativo`. Teste com adiantamento maior que o líquido. Task 10 precisa bloquear o fechamento (anotado no contrato).

## Defeitos achados e corrigidos na revisão

- **VT em mês parcial:** o custo era dividido pelos dias úteis do mês inteiro, não pelos dias aplicáveis ao vínculo. Vínculo admitido no meio do mês levava VT cheio. Corrigido; teste com VT 5.000 esperando 2.727 (o código anterior daria 5.000).
- **Teto de VT em mês parcial:** o teto de 6% já era sobre salário proporcional e ainda era multiplicado pelos dias. Agora custo e teto são proporcionais aos dias com benefício, cada um uma vez.
- **Lint:** `jest.fn()` sem tipo no falso `tx` do spec do mestre (`mestres.service.spec.ts`), trocado por `mock()`.
- **Formatação:** prettier aplicado nos arquivos de regras tocados.

## Mutantes (deducoes.spec, um por vez)

| Mutante | Resultado |
|---|---|
| M1: VT usa dias úteis do mês (defeito acima) | morto (1 falha) |
| M2: pensão fora da base do IRRF | morto (3 falhas) |
| M3: teto de VT 6% vira 60% | morto (1 falha) |
| M4: líquido negativo volta a lançar erro | morto (2 falhas) |

Total: 4 mortos, 0 sobreviventes, 0 equivalentes identificados. Mutantes não feitos em mestre/DTO/service nem no e2e.

## Números verdes (2026-12-09, conferido pelo dev)

**Unitários** (`npx jest --runInBand <arquivo>`, um por vez, NODE_OPTIONS 1024):
- `regras/deducoes.spec.ts`: 15/15 em UTC, America/Sao_Paulo e Asia/Tokyo
- `regras/motor-proventos.spec.ts`: 31/31 em UTC, America/Sao_Paulo e Asia/Tokyo
- `mestres.service.spec.ts`: 17/17 (UTC)
- `regras/tabelas.spec.ts` 17/17, `regras/verbas.spec.ts` 16/16, `regras/convencao.spec.ts` 12/12, `tabelas-folha.service.spec.ts` 7/7, `competencias.service.spec.ts` 11/11, `convencoes.service.spec.ts` 14/14 (UTC)

**Propriedade simples** (dentro de deducoes.spec): 300 cenários gerados com semente fixa. Checa `liquido === proventos − deducoes` e que a mesma entrada dá o mesmo resultado. Passou.

**E2E** (Postgres descartável `praxisrh-folha7-pg`, porta 127.0.0.1:5480, 23 migrations aplicadas até `20261211050000_mestre_deducoes`):
- `folha-mestres` 16/16
- `folha-consolidacao` 4/4
- `folha-modulo` 5/5
- `grants` 37/37

**Lint e build:** eslint nos arquivos alterados sem erro; prettier --check ok; `nest build` exit 0.

## NÃO verificado

- Revisão sonnet independente e conferência do agente principal.
- Mutantes em mestre, DTO, service e e2e.
- Repetição 15 ou 30 vezes: não rodei. Os testes são determinísticos, mas não há prova de estabilidade.
- Suíte e2e completa: só os quatro arquivos de folha e grants.
- RLS específica de folha: não há e2e RLS para MestreFolha/DependenteFolha nesta etapa.
- Fechamento bloqueado por líquido negativo: é da task 10, ainda não existe.
- Validade legal da regra de pensão no IRRF: aguarda contador.
- Remoto: não conferi com `git fetch`. Nada foi enviado.
