# Revisão geral da folha — 2026-12-10

Referência: develop 88891fd, conferida com fetch. Revisão estática por Codex e revisor gpt-6.2-sol medium. Não foram alterados código, configuração nem dados.

## Achados

1. Alta: adiantamento registrado depois de calcular não invalida a competência nem exige recálculo antes do fechamento; a folha pode ser fechada sem essa dedução. Ver `backend/src/folha/adiantamentos.service.ts:39` e `backend/src/folha/competencias.service.ts:290`.
2. Alta: segunda parcela do 13º é calculada usando metade do valor atual e ignora a primeira parcela persistida; se o salário ou os avos mudarem entre parcelas, a soma diverge do total. Ver `backend/src/folha/decimo.service.ts:192` e `docs/CONTRATO-FOLHA.md:154`.
3. Alta: cálculo de competência seleciona dependentes com `ate: null` sem respeitar `desde` e término na data de competência; cálculo retroativo pode usar dependentes errados. Ver `backend/src/folha/calculo.service.ts:265`.
4. Média: motor aplica taxas de horas extras da convenção a todo o mês mesmo que sua vigência cubra só parte dele; a divisão HE50/HE100 usa limite do mestre e não o da convenção. Ver `backend/src/folha/regras/motor.ts:186`, `backend/src/folha/competencias.service.ts:520` e `backend/src/folha/regras/consolidacao-ponto.ts:249`.

## Verificado

Inspeção estática independente da versão identificada. Contrato registra regras de pensão e demais regras fiscais a validar com contador. Fetch executado; develop e origin/develop estavam no mesmo commit.

## NÃO verificado

Testes e build não executados: após 30 segundos a carga WSL permaneceu acima de 3 e outras sessões estavam executando processos pesados. Os achados são inferidos do código; falta reproduzi-los por testes de integração. Nenhuma análise legal ou validação com contador. Outros módulos não foram revisados integralmente.

## Implementação da correção

Em 2026-12-10, Codex GPT-6.2 Sol, esforço medium, no lugar do Haiku indisponível. Branch `fix/folha-revisao-geral`, base `88891fd`.

- Fechamento compara os adiantamentos lançados e deduzidos por vínculo sob a trava da competência. Lançamento exige snapshot e devolve o recibo do registro gravado.
- Segunda parcela usa a primeira parcela persistida. O lançamento bloqueia falta da primeira e primeira superior ao total atual, decisão do dono. INSS e IRRF mantêm o cálculo sobre o total.
- Seleção mensal usa vigências inclusivas em dia civil. Vigência parcial bloqueia até validar a regra com contador, conforme decisão do dono.
- Taxa de HE respeita vigência da convenção. O limite mensal usa o maior valor definido quando a convenção cobre o período do vínculo. Se o limite parcial puder alterar a classificação, bloqueia sem estimar rateio. A correção conserva buckets conferidos manualmente.

### Verificado na implementação

- `git diff --check` sem apontamentos. Inspeção estática do fluxo de trava, tenancy, recibos e erros.
- `npm ci --prefer-offline` concluído na janela de carga dentro do limite.
- Testes de regressão escritos para fechamento concorrente com adiantamento, recálculo e fechamento, primeira parcela ausente ou superior ao total, alteração salarial, escopo por tenant, vigência parcial e integral de dependentes, e taxas e limites de HE.

### NÃO verificado na implementação

- Build, lint, suítes unitárias e HTTP, três fusos e PostgreSQL descartável. A carga WSL permaneceu acima de 3 após mais de 30 segundos (5,20 e 3,29 nas aferições), então os lotes foram suspensos conforme a regra do dono.
- Mutantes da correção executados 0. Mortos 0, sobreviventes 0 e equivalentes 0 medidos. Injetar um de cada vez após liberar a máquina.
- Simulação de falha transacional, teste de corrida e graphify AST pendentes.

### Retomada da verificação

Em 2026-12-10, Codex GPT-6.2 Sol, esforço medium.

- Prisma generate e build passaram. Lint dos arquivos alterados passou antes dos últimos testes adicionais e do ajuste da fixture HTTP de dependentes.
- Em UTC passaram: adiantamentos 6/6, competências 25/25, convenções 14/14, décimo 11/11 e motor 36/36. Cálculo 1009/1009 antes de cinco testes adicionais para a consulta por vigência, a recusa de períodos parciais e os buckets manuais e automáticos.
- O PostgreSQL 16 descartável aplicou 40 migrações. Em UTC o e2e de cálculo passou 7/8, incluindo concorrência entre adiantamento e fechamento e rollback controlado depois de gravar adiantamento. O caso de dependentes falhou no PUT da fixture: ela reenviava `ate`, campo somente leitura. O payload foi corrigido para enviar só os campos aceitos. O contêiner foi removido e a porta 55442 ficou sem listener.
- `git diff --check` passou na última versão.

### NÃO verificado após a retomada

- Reexecução do cálculo unitário com os cinco testes novos, lint final e e2e corrigido de dependentes.
- E2E de 13º/rescisão e ensaios em America/Sao_Paulo e Asia/Tokyo. Mutantes da correção ainda 0 executados. A carga registrou 5,53 e seguiu em 4,40 após 30 segundos, acima do limite de 3. A segunda rodada descartável nem iniciou.
- Revisão independente e grafo AST.
