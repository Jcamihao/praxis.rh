# Conectores 2, item 2: ajuste de batida em competencia fechada vira "tardio"

Rodada 2 (correcoes-1.md). Branch feat/folha-ajuste-tardio. Sem commit.

## Modelo
- Tabela nova AjusteTardio (migration 20261221120000_ajuste_tardio): registro imutavel, um por evento. tipo ALTEROU (PUT) ou EXCLUIU (DELETE). Coluna tardiaDaCompetencia e a migration antiga foram removidas.
- RLS ENABLE + FORCE, policy tenant_isolation. GRANT SELECT, INSERT ao praxis_rh_app. Sem UPDATE nem DELETE.
- Escrita na mesma transacao da batida. Falha no registro desfaz a batida.

## Regras
- PUT ou DELETE em mes fechado gera 1 registro. Mes aberto gera nenhum e devolve tardia null.
- DELETE sem linha (no-op) nao gera registro.
- ajustesTardios do consolidado = dias distintos do vinculo (ALTEROU e EXCLUIU do mesmo dia contam uma vez).
- Periodo: criadoEm entre 00:00 de SP do primeiro dia e 00:00 de SP do dia seguinte ao ultimo. Fronteira em dia civil de Sao Paulo, nao UTC.
- Aviso por competencia: "ajuste tardio de AAAA-MM: acertar por estorno"; com exclusao no mes, acrescenta " (inclui exclusão)". Ordem crescente.
- Repetir o PUT em outro mes gera registro novo no mes dele. O registro antigo nao muda nem e recontado.
- DELETE muda a resposta de 204 para 200 com { tardia }. Front compativel: repositorio-ponto.http.ts ignora o corpo (revisao sonnet confirmou).

## Decisoes fora do contrato
- Overlay de ajustesTardios em competencias.service.ts. consolidacao-ponto.ts sem mudanca.
- Metodo aplicarConvenios extraido para reduzir o diff do map.
- prisma format: mexeu em linhas nao relacionadas do schema. Restaurei a versao sem format; o schema so tem as linhas de AjusteTardio e os back-relations em Escritorio e Vinculo.
- Teste de consolidacao em ponto-tardio usa empresa propria por teste (sem ordem).

## Numeros
- Unit: ajustes-tardios 5/5, entrada 4/4, competencia-fechada 7/7, competencias.service.spec 26/26. Em UTC, America/Sao_Paulo e Asia/Tokyo: todos verdes.
- e2e (Postgres 16 descartavel, porta 55462, container parado; porta sem listener):
  - ponto-tardio 8/8 (fuso do ambiente, nao forcado; so os unit rodaram nos 3 fusos).
  - ponto-rls (serial) 16/16.
  - ponto 21/21, ponto-cenarios 7/7, folha-consolidacao 5/5, folha-visao 11/11.
- tsc --noEmit -p tsconfig.build.json limpo. eslint e prettier --check limpos nos arquivos tocados.

## Mutantes (um por vez, so o teste afetado)
- M-a: nao registrar EXCLUIU no DELETE. MORTO (2 falhas: ponto-tardio).
- M-b: contar por dia+tipo em vez de dia distinto. MORTO (1 falha: ajustes-tardios.spec).
- M-c: fronteira em UTC em vez de SP. MORTO (1 falha: ponto-tardio, fronteira).
- Mutantes da rodada 1 (ignora ano, conta competencia nula, ausente conta 1, DELETE sem tardia): MORTOS. Nao reexecutados nesta rodada.
- Sobreviventes: nenhum. Equivalentes: nenhum identificado.

## NAO verificado
- Repeticao de testes (15/30x). Nao rodei.
- Revisor sonnet na rodada 2. Nao rodei.
- Limite lt vs lte do periodo tem teste de fronteira, mas sem mutante dedicado de lt/lte.
- ponto-cenarios, folha-consolidacao e folha-visao rodaram verdes, sem cobrir ajuste tardio especificamente.
- Sem tela (escopo do contrato).
- prisma generate escreveu no node_modules compartilhado com praxis-wt-develop (backend/node_modules e link).
