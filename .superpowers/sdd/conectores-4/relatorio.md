# Relatorio conectores-4: teto mensal de HE (item 4)

Data: 2026-12-16. Executor: haiku (medium). Sem commit. Branch feat/folha-teto-he.

## Arquivos
- backend/prisma/schema.prisma: MestreFolha.tetoHeMensalMinutos Int?
- backend/prisma/migrations/20261220120000_mestre_teto_he (coluna + GRANT UPDATE, padrao da convencao)
- backend/prisma/migrations/20261220121000_pendencia_teto_he (CHECK de origem inclui FOLHA_TETO_HE)
- backend/src/folha/regras/consolidacao-ponto.ts: excedenteDoTeto, ParametrosConsolidacao.tetoHeMensalMinutos, ligado em consolidarPonto
- backend/src/folha/regras/entrada.ts: minutosHeAcimaDoTeto (SnapshotConsolidado, CAMPOS_MINUTOS, snapshotZerado), snapshotValido aceita ausente = 0
- backend/src/folha/mestre-dto.ts, mestres.service.ts, competencias.service.ts (select do teto)
- backend/src/lembretes/pendencias/fontes/fonte-teto-he.ts (+ .spec.ts), tipos.ts, lembretes.module.ts
- backend/src/folha/regras/consolidacao-ponto.spec.ts, competencias.service.spec.ts (fixture), backend/test/folha-mestres.e2e-spec.ts

## Numeros (2026-12-16)
- tsc -p tsconfig.build.json: limpo
- eslint e prettier --check nos arquivos tocados: limpos
- Jest (um arquivo por vez): consolidacao-ponto 29/29; fonte-teto-he 8/8 (TZ UTC, America/Sao_Paulo, Asia/Tokyo); mestres.service 24/24; competencias.service 25/25; calculo.service 1014/1014; convencoes 14/14; decimo 13/13; deducoes 25/25; motor-ausencias 23/23; motor-proventos 36/36; rescisoes 8/8; fonte-mestre-incompleto 7/7; pendencias-regra.service 21/21
- e2e folha-mestres (Postgres descartavel postgres:16-alpine, porta 127.0.0.1:55457, container parado, porta sem listener): 18/18

## Mutantes (um por vez)
- M1 remove piso (Math.max(0, x - teto) -> x - teto): sobreviveu na 1a rodada; morto apos teste "abaixo do teto". Nota: o mutante "> por >=" do contrato nao existe no codigo; usei o piso.
- M2 fonte sem filtro FOLHA: morto (1 falha).
- M3 teto nulo tratado como zero (excedente = total): morto (1 falha).

## Decisoes fora do contrato
- Migration separada para o CHECK de origem (sem ela o INSERT de FOLHA_TETO_HE quebra).
- GRANT UPDATE da coluna nova (sem ele o PUT do mestre falha no papel app).
- Snapshot antigo: ausente = 0 na validacao; o tipo continua com o campo obrigatorio, mas linha antiga no banco pode vir sem ele.
- Prazo da pendencia (contrato omisso): fim da competencia + 5 dias, com clamp no hoje.
- Titulo: "Horas extras acima do teto MM/AAAA - <nome>".
- PUT aceita null para limpar o teto.
- Frontend nao alterado (listas de origem em frontend/... nao incluem FOLHA_TETO_HE).

## NAO verificado
- Filtro Prisma de JSON (dados path + gt 0) nao foi executado contra Postgres real: so mock e tipo.
- Consolidacao real com excedente e pendencia criada/resolvida em banco: sem e2e.
- folha-consolidacao e demais e2e nao rodados; suite inteira nao rodada.
- Revisor sonnet nao rodou (condicao obrigatoria do contrato nao se aplica: sem dado de saude, assinatura ou papel).
- graphify-out/ criado por graphify update (nao commitar).


## Rodada 2 (2026-12-16): e2e de ponta a ponta do teto

- Novo: backend/test/folha-teto-he.e2e-spec.ts (5 testes). Batida 630 min em dia util (150 de HE), teto 60; consolidacao pela API; fonte FOLHA_TETO_HE real (app.get(FonteTetoHe)).
- (a) snapshot minutosHeAcimaDoTeto = 90; minutosHe50 = 150 e minutosHe100 = 0 (total pago inalterado).
- (b) coleta devolve 1 candidato, chave TETOHE:<vinculoId>:2026-03, venceEm = hoje (prazo 2026-04-05 ja passou, clamp).
- (e) outro escritorio: 0 candidatos e consolidacaoVinculo vazio (RLS).
- (d) abril consolidada: 2 candidatos; abril FECHADA (update como dono, via comoOwner): 1 candidato.
- (c) teto subido para 200 e consolidado refeito: 0 candidatos.
- Filtro JSON do Prisma (path + gt 0) funcionou contra Postgres real na 1a execucao. Nenhuma correcao na fonte.
- Numeros: e2e folha-teto-he 5/5 em TZ=UTC, America/Sao_Paulo e Asia/Tokyo (um por vez). Postgres descartavel postgres:16-alpine em 127.0.0.1:55458, migrations aplicadas, container removido e porta sem listener.
- tsc -p tsconfig.build.json limpo. eslint e prettier --check limpos nos arquivos tocados (inclui folha-teto-he e folha-mestres e2e).
- PATCH de consolidacao nao recalcula minutosHeAcimaDoTeto: corrigir HE a mao nao tira o candidato. Para tirar, refazer o consolidado (ou corrigir o campo novo pelo PATCH). Nao coberto pelo e2e.
- Resolvido da lista NAO verificado: filtro JSON contra Postgres real; consolidacao com excedente e pendencia em banco. Ainda sem e2e: folha-consolidacao e suite inteira; revisor sonnet.


## Rodada 3 (2026-12-16)

- Teto nulo: PUT tetoHeMensalMinutos null -> GET null (e2e folha-mestres e folha-teto-he). @Type(() => Number) nao vira 0; DTO sem mudanca. Coleta sem pendencia com teto nulo (e2e).
- Campo minutosHeAcimaDoTeto saiu de CAMPOS_EDITAVEIS: aplicarCorrecao recusa (null) e PATCH devolve 400 (e2e). Snapshot ainda guarda o campo calculado.
- Unit: consolidarPonto com teto 60 (150 HE -> 90 acima, total 150 inalterado), teto 0 (tudo), teto null (0). competencias.service.spec: mestre com teto 100 chega ao consolidado (20 acima).
- Mutante ligacao->null (consolidarPonto ignora o teto do mestre): competencias.service.spec Tests:       1 failed, 25 passed, 26 total (morto). Arquivo restaurado: true.
- Numeros: consolidacao-ponto.spec 31/31 e competencias.service.spec 26/26 em UTC, America/Sao_Paulo e Asia/Tokyo. e2e folha-mestres 19/19 e folha-teto-he 6/6 em cada fuso. Postgres descartavel postgres:16-alpine em 127.0.0.1:55459, removido; porta sem listener. tsc limpo; eslint e prettier nos arquivos tocados limpos.

### Limitacoes documentadas
- PATCH de consolidacao nao recalcula minutosHeAcimaDoTeto. Para mudar o excedente, refazer o consolidado (POST consolidar). PATCH com o campo e recusado (400).
- Teto maximo do mestre (44640 min/mes) e limite da faixa de 50% (20000) sao independentes: cada um tem sua propria faixa de validacao.

### Mutantes (correcao)
- M1 (> por >=) em excedenteDoTeto: MUTANTE EQUIVALENTE. Com Math.max(0, total - teto), no empate total = teto o resultado ja e 0 nos dois casos; trocar > por >= nao muda nenhuma saida.
- O mutante real que sobreviveu na rodada 1 foi remover o piso (Math.max); morto pelo teste "abaixo do teto".
