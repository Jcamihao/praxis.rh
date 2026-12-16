# Relatorio conectores-5: visao "como a folha ve" o mes do Ponto

Branch feat/folha-visao-ponto. Nao commitado.

## Arquivos
- backend/src/folha/visao-folha.service.ts (novo): VisaoFolhaService.visao(tx, ator, vinculoId, ano, mes)
- backend/src/folha/visao-folha.controller.ts (novo): GET /ponto/:vinculoId/visao-folha, papeis ADMIN e ANALISTA, Cache-Control no-store
- backend/src/folha/visao-folha-dto.ts (novo): ano 2000-2100, mes 1-12
- backend/src/folha/folha.module.ts: registra controller e service
- backend/src/folha/competencias.service.ts: lerPeriodo deixou de ser private (reuso sem duplicar)
- backend/src/folha/regras/consolidacao-ponto.ts: PADRAO exportado
- backend/test/folha-visao.e2e-spec.ts (novo): 6 testes

## Numeros
- e2e folha-visao: 6/6 verde (UTC, America/Sao_Paulo, Asia/Tokyo)
- regressao: competencias.service.spec 26/26; folha-consolidacao e2e 5/5
- tsc --noEmit build limpo; eslint e prettier --check limpos nos arquivos tocados

## Mutantes (um por vez, so folha-visao e2e)
- M1 sem checar FOLHA: MORTO (sem FOLHA ligada)
- M2 padrao noturno trocado sem mestre: MORTO (sem mestre)
- M3 vinculo sem filtro de escritorio: SOBREVIVENTE. RLS barra o vinculo de outro escritorio, o 404 continua. Defesa em profundidade, nao teste proprio.

## Decisoes fora do contrato
- Rota NAO foi para ponto.controller.ts/ponto.module.ts. FolhaModule importa PontoModule; Ponto importar Folha fecharia ciclo. Rota fica em controller da Folha com prefixo /ponto.
- Sem FOLHA = 404 (contrato), nao 403 do ModuloGuard padrao. Checagem feita no servico.
- Nao criei spec unitario do servico; cobertura via e2e.

## NAO verificado
- 403 para papel fora de ADMIN/ANALISTA: enum Papel so tem esses dois valores, sem como testar.
- Visao com competencia CONSOLIDADA/FECHADA: nao testado explicitamente (lerPeriodo nao le snapshot, por leitura do codigo).
- Revisao sonnet: nao feita (pendente, obrigatorio por ser dado de saude/ponto).
- Demais specs de ponto (ponto.e2e, ponto-cenarios) nao rodados.
- Container e2e removido ao fim (ver abaixo).

## Rodada 2 (revisao sonnet)
- Item 1 (MEDIA): lerPeriodo ganhou vinculoIds? (filtro nas consultas por vinculo). consolidar() segue sem filtro. A visao pede so o vinculo. Teste: pedir A nao decifra a licenca de B nem registra leitura de B (spy em CriptografiaService.decifrar; controle com B decifra).
- Item 2 (MEDIA): LEU com alvo ConsolidacaoVinculo:<vinculoId>. Teste confere 1 linha por visao.
- Item 3 (MEDIA): 53 saiu do service e virou HORA_NOTURNA_PADRAO exportado em consolidacao-ponto.ts (default do schema MestreFolha.horaNoturnaMinutos = 53, conferido). NAO coloquei dentro de PADRAO: ParametrosConsolidacao e usado pela consolidacao, que nao le hora noturna; incluir obrigaria mudar tipo e select do mestre. Mestre: visao mantem o proprio findFirst (1 consulta). lerPeriodo le mestre so no ramo PONTO ligado e nao devolve; reaproveitar inflaria a mudanca.
- Item 4: e2e com MestreFolha (teto 600, 21:00-06:00, hora 52) passa. CONSOLIDADA: visao calcula na hora, nao le nem altera snapshot gravado (adulterado para 9999 e lido de volta). FECHADA: mesmo teste (estado forcado por DB). Fora da janela (mes 1, admissao fev) = 404. UUID invalido = 400 (ParseUUIDPipe).
- Item 5: 404 sem FOLHA mantido. Mutante de filtro de escritorio (M3) = equivalente por RLS (defesa em profundidade). Dado de saude: snapshot.afastamentos expoe categoria de pagamento (ex.: EMPRESA_15_DIAS, MATERNIDADE_EMPRESA) e datas a ADMIN/ANALISTA, mesmo publico do consolidar/exportacao. Aceito; A CONFIRMAR COM O DONO.
- Item 6: ponto-rls.e2e-spec.ts NAO roda na config padrao (jest-e2e.json exclui *-rls, "No tests found", exit 1). Roda na config serial (jest-e2e-serial.json): 14/14 verde. npm run test:e2e nao roda os RLS; so test:e2e:serial.

### Mutantes rodada 2
- M3 sem filtro de escritorio: sobrevivente (equivalente por RLS)
- M4 lerPeriodo ignora vinculoIds: MORTO (nao decifra licenca de B)
- M5 LEU sem alvo: MORTO (calcula + nao decifra)

### Numeros rodada 2 (UTC salvo indicado; Postgres descartavel 55460)
- folha-visao e2e: 11/11 UTC, America/Sao_Paulo, Asia/Tokyo
- folha-consolidacao e2e: 5/5 UTC
- ponto.e2e: 21/21 UTC
- ponto-cenarios e2e: 7/7 UTC
- ponto-rls e2e (serial): 14/14 UTC
- competencias.service.spec unit: 26/26 UTC e SP
- tsc build limpo; eslint e prettier --check limpos nos arquivos tocados

## NAO verificado (rodada 2)
- ponto-rls em Tokyo/SP; demais specs de folha nao listados.
- Revisao sonnet da rodada 2 ainda nao feita.
- Snapshot FECHADA real (estado forcado no banco, nao pelo fluxo fechar()).
