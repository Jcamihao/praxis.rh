# Revisão da task 9 da folha: 13º (accrual e parcelas) e rescisão com projeções

Data: 2026-12-09. Branch `feat/folha-decimo-terceiro`, base `develop` fdc3c25. Executor: Claude Haiku 5.5 (dev). Conferência independente do agente principal: pendente.

## Commits

Rodada 1:
- `eaf3cbb` feat(folha): regras de 13o com avos, media e parcelas (base propria de INSS e IRRF)
- `77dfc5c` feat(folha): tratamentos das verbas de 13o, ferias rescisorias e aviso
- `32fcdbb` feat(folha): regras de rescisao com aviso, multa FGTS e bloqueios
- `44c838e` test(folha): media do 13o usa so os meses com dado
- `8f8a14f`, `b881145`, `bc2579f` docs (CONTRATO 10-C, este relatório da rodada 1, HANDOFF)

Rodada 2 (revisão sonnet: 1 bloqueia, 3 alto):
- `7bcb2e4` fix(folha): 13o com salario vigente, multa FGTS informativa e aviso na base FGTS
- `6e25c6d` test(folha): guarda do saldo x salario base e duplicata de mes no 13o
- `68d7708` docs(folha): contrato 10-C revisado
- docs: este relatório e HANDOFF (commits próprios)

## Mudanças da rodada 2 (decisões do dono, 2026-12-09)

- **B1 multa FGTS:** 40% × (saldo FGTS informado + 8% × base FGTS). Golden: 40% × (5.000,00 + 8% × 4.000,00) = 2.128,00. Invariante reescrita com fórmula independente (soma as verbas do resultado, não o código).
- **D1/A2 multa informativa:** `multaFgts40` no resultado, fora de proventos e líquido. Aviso `multa depositada na conta do FGTS, nao paga na rescisao`. MULTA_FGTS40 removida do catálogo de verbas.
- **D2/A1 salário vigente:** todos os avos (e a projeção do aviso) usam `salarioCentavos` da entrada. Meses carregam só dias de vínculo e variáveis. Teste de aumento no ano.
- **D3/A3 aviso na base FGTS:** AVISO_INDENIZADO com `baseFgts = true` (INSS e IRRF sem incidência). Divergência registrada no contrato como a validar.
- **M5:** saldo de salário máximo 30 dias; 31 dá `dados da rescisao invalidos`.
- **M2:** mês duplicado e mais de 12 meses rejeitados.
- **M3:** média de HE usa só meses que geram avo (15 dias ou mais), na soma e no divisor. Mês de 14 dias com variável não entra.
- **M1/M4:** `exigirSaldoSemSalarioBase` chamada em `comporLinha`. Teste com mock de `apurarProventos` (`deducoes-guarda.spec.ts`). Fronteiras por data ficam para a Task 10 (pendência registrada no contrato).
- Testes novos: dependentes na rescisão (IRRF do saldo 19.000 e do 13º 37.000); salário variável (306.000); aviso de 45, 60, 87, 90 dias (5, 10, 19, 20 anos); 21 e 25 anos (teto 90); 19/20/21 anos; pedido não cumprido com 13º e férias proporcionais; multa zero em PEDIDO; saldo de 31 dias rejeitado.

## Testes verdes (jest --runInBand, um arquivo por vez, 2026-12-09, após a rodada 2)

| Arquivo | UTC | America/Sao_Paulo | Asia/Tokyo |
|---|---|---|---|
| decimo.spec.ts | 26/26 | 26/26 | 26/26 |
| rescisao.spec.ts | 40/40 | 40/40 | 40/40 |
| verbas.spec.ts | 25/25 | 25/25 | 25/25 |
| deducoes.spec.ts | 25/25 | 25/25 | 25/25 |
| motor-proventos.spec.ts | 30/30 | 30/30 | 30/30 |
| motor-ausencias.spec.ts | 23/23 | 23/23 | 23/23 |
| deducoes-guarda.spec.ts | 1/1 | 1/1 | 1/1 |

Prettier e eslint nos arquivos alterados: limpos. `nest build`: EXIT 0. `graphify update .`: EXIT 0 (AST).

## Mutantes (rodada 2; um por vez; arquivo restaurado com `git checkout --`; git status limpo a cada um)

Total 16 (A a P), mais uma reexecução de L e N após correção de teste/âncora. Mortos: 16/16. Sobreviventes na primeira rodada: L (duplicata: o teste usava 13 meses e caía no limite de 12), corrigido. Equivalentes: nenhum identificado.

| # | Mutante | Arquivo de teste | Resultado |
|---|---|---|---|
| A | multa com 7% na base (em vez de 8%) | rescisao | morto (3) |
| B | multa sem base de 8% | rescisao | morto (3) |
| C | multa em PEDIDO | rescisao | morto (2) |
| D | floor → round na projecao do aviso | rescisao | morto (2) |
| E | cap de 91 dias | rescisao | morto (3) |
| F | 10 anos viram 50 dias (3 por ano → 2) | rescisao | morto (12) |
| G | dependentes zerados na rescisao | rescisao | morto (1) |
| H | salario vigente zerado no 13o | decimo, rescisao | morto (10 e 18) |
| I | mes de 14 dias gera avo | decimo | morto (3) |
| J | saldo aceita 31 dias | rescisao | morto (1) |
| K | guarda removida de comporLinha | deducoes-guarda | morto (1) |
| L | mes duplicado aceito | decimo | sobreviveu (1a); morto após correção do teste (1) |
| M | media com mes de 14 dias | decimo | morto (2) |
| N | multa truncada (em vez de arredondada) | rescisao | âncora falhou na 1a; morto após correção (1) |
| O | aviso fora da base FGTS | rescisao | morto (3) |
| P | aviso indenizado sem base FGTS | verbas, rescisao | morto (1 e 3) |

Mapeamento das 10 sugestões do revisor: multa com 8% (A, B); floor→round (D); cap 91 (E); 60 dias (F); dependentes zerados (G); salário do último mês (H, salário vigente zerado); mês de 14 dias (I, M); saldo 31 (J); multa em PEDIDO (C); multa truncada (N).

## Desvios das decisões e do plano

1. Terço da rescisão embutido em FERIAS_VENCIDAS e FERIAS_PROPORCIONAIS (uma verba). TERCO_FERIAS tributa, e o tratamento é fixo por código.
2. Multa FGTS é campo informativo, não verba. Fórmula 40% × (saldo + 8% × base), a validar.
3. Pedido não cumprido recebe 13º e férias proporcionais além do desconto de 30 dias (interpretação; a validar).
4. Desconto de aviso sem incidência de INSS, IRRF e FGTS (a validar).
5. Projeção do aviso = `floor(dias ÷ 30)` avos. Fim fictício do aviso não gera meses extras.
6. Pensão bloqueada na rescisão e fora do IRRF do 13º (ambíguo; não decidido).
7. Aviso indenizado na base FGTS (Súmula 305 TST), divergência do plano original: a validar com contador.

## NÃO verificado

- Sem Postgres e sem e2e (task sem banco).
- Nada chama `calcularRescisao` nem o 13º ainda: integração com o orquestrador é da Task 10.
- Fronteiras por data (saldo de salário x SALARIO_BASE, avos por admissão e desligamento, férias por período aquisitivo real) ficam para a Task 10. Pendência obrigatória no contrato.
- A guarda `exigirSaldoSemSalarioBase` é testada com mock de `apurarProventos`; não há cenário real que a dispare hoje.
- Regras validadas só contra golden à mão, não contra contador.
- Lint só nos arquivos alterados, não no projeto inteiro.
- `prisma generate` rodado no worktree só para o build; o client não entra em commit.
- `graphify-out/` gerado no worktree, não versionado, não commitado.
- Carga da máquina chegou a load 6 ao fim da verificação (passou de 3 em um momento); sem efeito nos resultados, mas foi acima do limite.
- Conferência independente do agente principal: pendente.
