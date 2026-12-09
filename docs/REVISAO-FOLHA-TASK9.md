# Revisão da task 9 da folha: 13º (accrual e parcelas) e rescisão com projeções

Data: 2026-12-09. Branch `feat/folha-decimo-terceiro`, base `develop` fdc3c25. Executor: Claude Haiku 5.5 (dev). Conferência independente do agente principal: pendente (ver "NÃO verificado").

## Commits

- `eaf3cbb` feat(folha): regras de 13o com avos, media e parcelas (base propria de INSS e IRRF)
- `77dfc5c` feat(folha): tratamentos das verbas de 13o, ferias rescisorias e aviso
- `32fcdbb` feat(folha): regras de rescisao com aviso, multa FGTS e bloqueios
- `44c838e` test(folha): media do 13o usa so os meses com dado (mutante M04 sobrevivente)
- docs: CONTRATO-FOLHA 10-C, este relatório e HANDOFF (commits próprios)

## Testes verdes (jest --runInBand, um arquivo por vez, 2026-12-09)

| Arquivo | UTC | America/Sao_Paulo | Asia/Tokyo |
|---|---|---|---|
| verbas.spec.ts | 22/22 | 22/22 | 22/22 |
| decimo.spec.ts | 21/21 | 21/21 | 21/21 |
| rescisao.spec.ts | 29/29 | 29/29 | 29/29 |
| deducoes.spec.ts | 25/25 | 25/25 | 25/25 |
| motor-proventos.spec.ts | 30/30 | 30/30 | 30/30 |
| motor-ausencias.spec.ts | 23/23 | 23/23 | 23/23 |

(decimo.spec: 20 antes do teste do commit 44c838e, 21 depois. Os demais números são da rodada anterior ao teste novo, que não toca esses arquivos.)

Lint (eslint) e prettier nos arquivos alterados: limpos. `nest build`: EXIT 0 (após `prisma generate`, que só regenera o client local, sem banco).

Cobertura por tipo (nomes dos testes em `decimo.spec.ts` e `rescisao.spec.ts`): 13º com avos (fronteira 14/15 dias, fevereiro, último dia do mês), média de HE, pendência, projeção do aviso (30 dias = 10 avos, 60 dias = 11), teto de 12 avos, parcelas (50% exato e meio centavo, IRRF com dependentes e redutor, teto do INSS); rescisão sem justa causa indenizada de 33 dias (golden), trabalhada, justa causa, pedido cumprido e não cumprido, acordo, férias fora do concessivo, combinações inválidas, insalubridade, periculosidade, pensão, aviso máximo de 90 dias, base zero, invariantes em 300 cenários (liquido = proventos − deduções, proventos não negativos, teto do INSS no 13º, multa exata, justa causa sem 13º nem férias proporcionais, determinismo). Gerador determinístico em `gerador-de-cenarios.ts` (semente fixa).

## Mutantes (um por vez, só o arquivo de teste afetado, restaurado com `git checkout --`)

Total 25. Mortos: 25 após ajuste. Sobreviventes: 1 na primeira rodada (M04), morto com teste novo no commit 44c838e. Equivalentes: nenhum identificado.

| # | Mutante | Arquivo de teste | Resultado |
|---|---|---|---|
| M01 | sem projeção de avos | decimo | morto (3) |
| M02 | 14 dias viram avo | decimo | morto (1) |
| M03 | sem teto de 12 avos | decimo | morto (1) |
| M04 | média divide por todos os meses com vínculo | decimo | sobreviveu; morto após teste novo (1) |
| M05 | 1ª parcela trunca meio centavo | decimo | morto (1) |
| M06 | IRRF do 13º sem dependentes | decimo, rescisao | morto (1) |
| M07 | IRRF do 13º sem dedução do INSS | decimo, rescisao | morto (1) |
| M08 | INSS do 13º sem teto | decimo, rescisao | morto (2) |
| M09 | avo do aviso arredonda para cima | rescisao | morto (5) |
| M10 | aviso sem base de 30 dias | rescisao | morto (7) |
| M11 | multa sem base FGTS | rescisao | morto (4) |
| M12 | justa causa recebe 13º | rescisao | morto (3) |
| M13 | pedido não cumprido sem desconto | rescisao | morto (1) |
| M14 | acordo não bloqueado | rescisao | morto (1) |
| M15 | férias fora do concessivo liberadas | rescisao | morto (1) |
| M16 | insalubridade liberada | rescisao | morto (2) |
| M17 | 13º com mês sem dado não bloqueia | rescisao | morto (1) |
| M18 | justa causa com férias proporcionais | rescisao | morto (3) |
| M19 | mês com 31 dias no saldo | rescisao | morto (10) |
| M20 | férias proporcionais sem projeção | rescisao | morto (2) |
| M21 | férias proporcionais com divisor 37 | rescisao | morto (5) |
| M22 | aviso sem teto de 90 | rescisao | morto (1) |
| M23 | férias vencidas tributadas | verbas, rescisao | morto (1 e 4) |
| M24 | 1ª parcela do 13º com INSS | verbas | morto (1) |
| M25 | multa FGTS tributada | verbas | morto (1) |

## Desvios das decisões e do plano

1. Terço da rescisão embutido em FERIAS_VENCIDAS e FERIAS_PROPORCIONAIS, não verba TERCO_FERIAS separada (tratamento é por código e TERCO_FERIAS tributa).
2. MULTA_FGTS40 é verba, não campo separado.
3. Multa = 40% × (saldo FGTS informado + base FGTS da rescisão). A decisão 4 fala em "40% do saldo informado + base FGTS"; a invariante de teste usa a mesma fórmula. Validar.
4. Projeção do aviso = `floor(dias ÷ 30)` avos. O fim fictício do aviso não gera meses extras de 13º.
5. Pensão bloqueada na rescisão, não modelada no 13º (ambíguo, não decidido).
6. Pedido não cumprido também recebe 13º e férias proporcionais (a decisão 5 só diz o desconto; interpretei como aditivo). Validar.
7. Desconto de aviso sem incidência de INSS/IRRF/FGTS (não estava na tabela de tributação). Validar.

## NÃO verificado

- Não rodei a suíte inteira nem e2e. Não há Postgres nesta task (sem e2e), conforme a regra da task.
- Não há integração entre a rescisão e o orquestrador de cálculo (Task 10): nada chama `calcularRescisao` ainda.
- Regras validadas só contra os golden de hand calc, não contra contador.
- `contarDependentes` e `basesDe` foram exportados de `deducoes.ts` para reuso; sem mudança de comportamento.
- Não rodei lint no projeto inteiro, só nos arquivos alterados.
- Mutantes feitos só em arquivos de regra; não mutei rotas (não existem nesta task).
- `prisma generate` foi rodado no worktree só para o build; o client gerado não entra em commit.
- Conferência independente do agente principal: pendente.
