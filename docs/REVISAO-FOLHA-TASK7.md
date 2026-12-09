# Revisão — task 7 (deduções)

Data 2026-12-09. Branch `feat/folha-deducoes`, base `develop` 5c023f4, worktree `praxis-folha-task7`. Executor original: Codex (2026-12-07, parcial, não commitado). Ajustes e revisão: dev (haiku) a pedido do dono, sem push.

**Revisão sonnet:** sem BLOQUEIA (relatada pelo coordenador; golden recalculados à mão batem). Conferência final do agente principal: pendente.

## Decisões do dono aplicadas

1. **VT manual removido** do escopo (schema, migration `20261211050000_mestre_deducoes`, DTO, service, motor, testes). Desconto de VT = menor entre custo e 6% do salário-base, proporcional aos dias com benefício. O campo está obsoleto no plano e no `.superpowers/sdd/folha-task7/contrato.md` (este último é ignorado pelo git).
2. **Pensão reduz a base do IRRF.** Fixa ou percentual sobre (base INSS − INSS). Aviso de validação com contador em `docs/CONTRATO-FOLHA.md` (seção 10-A). Campo `pencao`: nome real do mestre; não renomeado.
3. **Falta em mês com reajuste** segue bloqueada, com mensagem `falta em mes com reajuste exige as datas das faltas`.
4. **Líquido negativo** não lança erro: linha com valor real e aviso `liquido negativo`. Task 10 precisa bloquear o fechamento.
5. **A1 (2026-12-09):** FALTA e DSR_FALTA limitados ao salário-base proporcional. Se a soma passar do salário, o DSR é cortado no que sobra e a linha sai com aviso `falta excede salario`. Base nunca negativa; sem exceção `base tributavel negativa` nesse caminho. DSR_FALTA sai da fração exata, não da FALTA já arredondada.

## Defeitos corrigidos

- **VT em mês parcial:** custo dividido pelos dias úteis do mês inteiro, não pelos dias aplicáveis ao vínculo. Corrigido.
- **Teto de VT em mês parcial:** o teto de 6% já era proporcional ao salário e ainda era multiplicado pelos dias. Agora custo e teto são proporcionais aos dias com benefício, cada um uma vez.
- **Falta acima do salário:** antes gerava base negativa. Agora limitada e avisada (A1).
- **Lint:** `jest.fn()` sem tipo no falso `tx` do spec do mestre, trocado por `mock()`.
- **Nomes e helpers (B1–B3):** `diarioNominal` virou `salarioMensalNominal`; `salarioProporcional` com resultado descartado virou `validarSalarios`; `arredondarFracao(x, 1n)` trocado por `paraCentavos` (valida faixa e sinal).

## Testes adicionados nesta rodada

- Falta: 19, 20, 21 e 22 de 22 (aviso e bases ≥ 0); 19 de 22 com valores exatos (FALTA 431818, DSR 68182); 22 de 22 (sem DSR); 18 de 22 sem aviso; vínculo parcial 10 de 12 (DSR 45454).
- M1: teto de VT com VT acima do teto, 12 aplicáveis e 2 faltas (VT 13636).
- M2: vínculo desligado em 20/03 (salário 340909, falta 22727, VT 19091).
- S13: VT não inteiro dá `valor de vt invalido`.
- M3: propriedade com LCG em BigInt (sem passar de 2^53), faltas de 0 a 22 dias úteis, percentualBps ≥ 1. Invariantes: bases ≥ 0; DEDUCAO ≥ 0; VT ≤ round(6% do salário-base); IRRF com pensão ≤ IRRF sem pensão; líquido = proventos − deduções; determinismo.
- M4: `mestres.controller.spec.ts` confere metadata `papeis` = ADMIN e ANALISTA.
- B11: e2e `folha-mestres` manda `vtDescontoManual: true` e recebe 400 (ValidationPipe com whitelist e forbidNonWhitelisted).

## Mutantes (um por vez, restaurado com `git checkout -- <arquivo>`, status limpo após cada um)

| Mutante | Arquivo | Resultado |
|---|---|---|
| S1: denominador do teto de VT `dias.aplicaveis` → `dias.mes` | regras/deducoes.ts | morto (2 falhas: teto VT parcial e desligamento) |
| S13: sem `exigirCentavos(vt)` | regras/deducoes.ts | morto (1 falha: `rejeita VT que não é inteiro`) |
| S16: ignora `desligamento` no mês | regras/vigencias-salariais.ts | morto (1 falha: vínculo desligado) |

Rodada anterior (código antes de A1, mesmo spec): 4 mutantes (VT com dias do mês, pensão fora do IRRF, teto 60%, líquido negativo lançando erro) mortos.

## Números verdes (2026-12-09, dev)

- `regras/deducoes.spec.ts`: 25/25 em UTC, America/Sao_Paulo e Asia/Tokyo.
- `regras/motor-proventos.spec.ts`: 31/31 (UTC).
- `mestres.service.spec.ts`: 17/17 (UTC).
- `mestres.controller.spec.ts`: 1/1 (UTC).
- E2E `folha-mestres` 17/17 (Postgres descartável `praxisrh-folha7-pg`, porta 127.0.0.1:5480, 23 migrations).
- eslint nos arquivos alterados: sem erro. prettier: aplicado nos arquivos alterados.
- `nest build`: exit 0.

## Não feito / não verificado

- **B9 (prisma format só nos dois campos):** não aplicado. `prisma format` reescreve mais de 300 linhas de outros modelos do schema. Pela regra do dono, não mexi. Os dois campos novos seguem sem alinhamento perfeito.
- **M4 (403 para papel não autorizado):** o decorator é mantido (contrato §6 exige ADMIN e ANALISTA). Mas o enum `Papel` tem só esses dois valores, então não há usuário autorizado a ser recusado. Coberto por teste de metadata, não por e2e 403.
- Mutantes em mestre, DTO e service: não feitos.
- Repetição de testes 15 ou 30 vezes: não feita.
- Suíte e2e completa e RLS específica de folha: não rodadas.
- Fechamento bloqueado por líquido negativo: é da task 10, ainda não existe.
- Validade legal da regra de pensão no IRRF: aguarda contador.
- Remoto: sem `git fetch`. Nada foi enviado.
