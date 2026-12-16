# Relatorio: item 1 conectores (destino das horas)

Data: 2026-12-16. Branch feat/folha-destino-horas. Sem commit.

## Regra
- Saldo do banco: positivo = credito do funcionario (nada compensado); negativo = horas devidas (HE do mes abatem).
- compensadasMin = usaBanco ? min(extras, max(0, -saldo)) : 0
- aPagarMin = min(extras - compensadas, teto); teto null = sem limite de pagamento
- excedentesMin = extras - compensadas - aPagar
- Invariante: compensadas + aPagar + excedentes = extras. minutosHe50/100 e o total pago nao mudam.
- horasExcedentesMinutos == minutosHeAcimaDoTeto sem banco. Com banco, o excedente e o que sobra depois de compensar; minutosHeAcimaDoTeto segue sem considerar o banco.

## Arquivos
- backend/prisma/schema.prisma (MestreFolha.usaBancoDeHoras Boolean @default(false))
- backend/prisma/migrations/20261222120000_mestre_banco_horas/migration.sql (coluna + GRANT UPDATE)
- backend/src/folha/regras/destino-horas.ts (+ .spec.ts, novo)
- backend/src/folha/regras/entrada.ts (campos horasCompensadasMinutos e horasExcedentesMinutos, defaults, nao editaveis)
- backend/src/folha/regras/consolidacao-ponto.ts (flag e teto no parametro, aplicarDestinoDasHoras)
- backend/src/folha/competencias.service.ts (select usaBancoDeHoras)
- backend/src/folha/mestre-dto.ts, mestres.service.ts (campo no PUT e no GET)
- backend/test/folha-rls.e2e-spec.ts (coluna no teste de grants)
- backend/test/folha-teto-he.e2e-spec.ts (fixture 03-03 + testes f, g, h)
- backend/src/folha/regras/consolidacao-ponto.spec.ts (bloco de destino)

## Verificacoes
- Jest unit (um por vez, --runInBand): destino-horas 8/8; consolidacao-ponto 36/36; entrada 4/4; competencias.service 26/26; mestres.service 24/24; calculo.service 1014/1014; motor-proventos 36/36; motor-ausencias 23/23.
- Jest e2e com Postgres descartavel (postgres:16-alpine, porta 55464, removido ao fim, porta sem listener): folha-mestres 19/19; folha-consolidacao 5/5; folha-teto-he 9/9 (3 novos); folha-visao 11/11; folha-rls serial 18/18.
- tsc --noEmit -p tsconfig.build.json: limpo. eslint e prettier --check nos arquivos tocados: limpos.
- Mutantes em destino-horas.ts (um por vez, spec destino-horas):
  - M1 compensa sem olhar o saldo: MORTO (4 falhas)
  - M2 a pagar sem limitar ao teto: MORTO (2 falhas)
  - M3 excedente ignora compensadas: MORTO (3 falhas)
  - Sobreviventes: 0. Equivalentes: nenhum identificado.

## Decisoes fora do contrato
- usaBancoDeHoras: null no PUT e recusado com 400 (ValidateIf + IsBoolean). Ausente mantem o valor atual.
- Mestre sem registro: PADRAO (usaBancoDeHoras false, teto null), sem 500.

## NAO verificado
- Rodada em TZ=UTC, America/Sao_Paulo e Asia/Tokyo: nao feita (regra nova nao tem data; os e2e rodaram na TZ padrao).
- Repeticao 15/30 vezes: nao feita (testes deterministicos).
- Revisao por subagente sonnet: nao feita (pendente).
- Mutantes so em destino-horas.ts; consolidacao-ponto.ts e entrada.ts nao foram mutados.
- Suite e2e completa e outros e2e de folha: nao rodados.

## Rodada 2 (2026-12-16)

Decisao do dono: compensacao usa o saldo ANTERIOR ao mes (saldo ate periodo.de - 1). O saldo final (bancoHorasMinutos) inclui as HE do mes e nao compensa.

Mudancas:
- Saldo anterior: saldoAnteriorDoPeriodo (consolidacao-ponto.ts) reaproveita saldoDoVinculo com hoje = dia anterior. competencias.service le o historico (carregar sem de) para o periodo e para o dia anterior.
- Comportamento novo: bancoHorasMinutos (saldo final) passa a ser acumulado desde a admissao, como no Ponto. Antes era so do periodo. Teste de consolidacao com banco mudou de 120 para 720 (e2e folha-consolidacao). Ponto-leitura: ajustes sem "de" agora tem limite superior "hoje".
- Aviso "vinculos sem jornada e sem marcacoes" continua so para o periodo (temMarcacaoNoPeriodo).
- destinoDasHoras lanca RangeError para extras negativas/NaN/infinitas, saldo NaN/infinito, teto negativo/infinito.
- snapshotValido: compensadas + excedentes <= minutosHe50 + minutosHe100.
- Propriedade: mulberry32 com Math.imul, 100 casos, contagens minimas por ramo asseridas.
- Caso sem banco usa saldo -200 (mata mutante que ignora a flag).
- e2e folha-teto-he: fixture ganhou 02-02 (-360); caso (f) saldo anterior -360 compensa 150, bancoHorasMinutos -570; (g) string "false" recusada (400).

Verificacoes (Rodada 2):
- Unit, TZ=UTC, America/Sao_Paulo, Asia/Tokyo: destino 16, consolidacao-ponto 39, entrada 4, competencias 26, mestres 24, calculo 1014, motor-proventos 36, motor-ausencias 23, ponto/* todos verdes (3 fusos).
- e2e (Postgres descartavel 55464, removido, porta sem listener): folha-mestres 19, folha-teto-he 9, folha-consolidacao 5, folha-visao 11, ponto-tardio 8, ponto 21, ponto-cenarios 7; serial folha-rls 18, ponto-rls 16.
- tsc limpo; eslint e prettier limpos nos arquivos tocados.
- Mutantes (um por vez, spec afetado): M1 compensa ignora saldo: MORTO (4 falhas); M2 saldo final no lugar do anterior: MORTO (2 falhas); M3 flag ignorada: MORTO (1 falha). Sobreviventes 0.

NAO verificado (Rodada 2):
- Repeticao 15/30 vezes: nao feita.
- Revisao sonnet da rodada 2: nao feita.
- Custo: leitura do historico completo por consolidacao cresce com o tempo. Nao medido.
- Suite e2e completa: nao rodada (so os listados).

## Rodada 3 (2026-12-16)

Correcao de regressao: a Rodada 2 mudou bancoHorasMinutos (saldo do periodo -> acumulado). Revertido.

Mudancas:
- Consolidado do periodo volta a usar carregar(where, periodo.ate, periodo.de), como na develop. bancoHorasMinutos volta a ser do periodo (e2e consolidacao: 120; teto-he (f): -210).
- Historico desde a admissao so para vinculos com usaBancoDeHoras true (saldosAnterioresDoBanco). Sem flag, nao ha segunda leitura. Teste novo: sem flag carrega 1 vez; com flag carrega 2 vezes, a segunda so para o vinculo com banco.
- Historico lido com carregar(..., hoje = dia anterior ao periodo): saldo anterior via saldoAnteriorDoPeriodo. ponto-leitura: ajustes sem "de" ganharam limite superior "hoje" (so o historico usa essa forma).
- Removido temMarcacaoNoPeriodo (nao e mais necessario).
- Nenhuma linha de spec existente foi removida ou alterada (git diff HEAD dos specs: so acrescimos).

Verificacoes (Rodada 3):
- Unit TZ=UTC, America/Sao_Paulo, Asia/Tokyo: destino 16, consolidacao-ponto 39, entrada 4, competencias 27, mestres 24, calculo 1014, motor-proventos 36, motor-ausencias 23, ponto/* verdes nos 3 fusos.
- e2e (Postgres descartavel 55464, removido, porta sem listener): folha-mestres 19, folha-teto-he 9, folha-consolidacao 5, folha-visao 11, ponto-tardio 8, ponto 21, ponto-cenarios 7; serial folha-rls 18, ponto-rls 16.
- tsc limpo; eslint e prettier limpos nos arquivos tocados.
- Mutantes (um por vez): M1 compensa ignora saldo: MORTO (4 falhas); M2 saldo final no lugar do anterior: MORTO (2 falhas); M3 flag ignorada: MORTO (1 falha). Sobreviventes 0.

NAO verificado (Rodada 3):
- Repeticao 15/30: nao feita.
- Revisao sonnet da rodada 3: nao feita.
- Custo do historico com a flag ligada: cresce com o tempo de admissao; nao medido.
- Suite e2e completa: nao rodada.

## Rodada 4 (2026-12-16)

Revisao sonnet (sem ALTA) tratada:
- MEDIA ajustes com corte: ponto-leitura.carregar ganhou parametro opcional ajustesAteHoje (default false). Sem ele, o groupBy de ajustes e o de antes (sem limite superior). saldosAnterioresDoBanco passa o corte. Testes em ponto-leitura.spec: sem corte = sem lte; com corte = lte; com de = mesmo de sempre.
- MEDIA PATCH: correcao que deixa HE abaixo de horasCompensadas + horasExcedentes e recusada com 400 e mensagem "correcao invalida: campo nao editavel, valor fora da faixa ou HE abaixo das horas compensadas e excedentes (campos calculados nao sao recalculados)". Teste no service (CONSOLIDADA) e unit em aplicarCorrecao. Campos calculados (horas*, minutosHeAcimaDoTeto) NAO sao recalculados na correcao.
- Comentario "Limite de HE por convencao" movido para junto de aplicarConvenios.
- Cobertura de ajuste posterior: e2e folha-teto-he com ajuste +500 em 04-05: nao entra no saldo anterior de marco nem no saldo do periodo (compensadas 150, banco -210).

Limitacoes para o handoff:
- Historico completo (carregar sem de) cresce com o tempo. So vinculos com usaBancoDeHoras true.
- Ajustes anteriores a admissao entram no saldo anterior (dados existentes, sem filtro por admissao).
- RangeError de destinoDasHoras: so com teto negativo/infinito ou extras/saldo invalidos. DTO impede teto fora de 0..44640 ou null; banco nao tem CHECK. Nao capturado: 500 se algum dia vier valor invalido. Recomendacao: CHECK no banco em migration futura.

Verificacoes (Rodada 4):
- prisma generate rodado nesta branch antes dos e2e (client compartilhado com outra worktree).
- Unit TZ=UTC, America/Sao_Paulo, Asia/Tokyo: ponto-leitura 8, destino 16, consolidacao-ponto 40, entrada 4, competencias 28, mestres 24, calculo 1014, motores 36/23, ponto/* verdes nos 3 fusos.
- e2e (Postgres descartavel 55467, removido, porta sem listener): folha-mestres 19, folha-teto-he 9, folha-consolidacao 5, folha-visao 11, ponto-tardio 8, ponto 21, ponto-cenarios 7; serial folha-rls 18, ponto-rls 16.
- tsc limpo; eslint e prettier limpos nos arquivos tocados.
- Mutante (remover o corte dos ajustes em filtroDeAjustes): MORTO (ponto-leitura.spec: 1 falha). Sobreviventes 0.

NAO verificado (Rodada 4):
- Repeticao 15/30: nao feita.
- Revisao sonnet da rodada 4: nao feita.
- Teste de PATCH 400 via HTTP (so service): nao feito.
- Suite e2e completa: nao rodada.
