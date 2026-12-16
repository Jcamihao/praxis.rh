# Conectores-3: drill-down do holerite (FolhaVerba.origens)

Branch: feat/folha-verba-origens. Sem commit.

## Arquivos
- backend/prisma/schema.prisma (FolhaVerba.origens Json?)
- backend/prisma/migrations/20261219130000_verba_origens (ADD COLUMN; sem GRANT novo)
- backend/src/folha/regras/origens-verba.ts (novo, puro)
- backend/src/folha/regras/entrada.ts (diasComHe aditivo, max 31, validacao)
- backend/src/folha/regras/consolidacao-ponto.ts (preenche diasComHe)
- backend/src/folha/calculo.service.ts (carrega ferias do periodo, grava origens)
- backend/src/folha/holerite-mapa.ts, holerite.service.ts, pdf/holerite-tipos.ts (expoe origens)
- Specs: origens-verba.spec.ts, entrada.spec.ts (novo), consolidacao-ponto.spec.ts, holerite-mapa.spec.ts, calculo.service.spec.ts
- backend/test/folha-origens.e2e-spec.ts

## Numeros (2026-12-16)
- Unit: origens-verba 8/8; consolidacao-ponto 22/22; entrada 7/7; holerite-mapa 10/10; calculo.service 1014/1014.
- E2E folha-origens: 4/4 (Postgres 16 descartavel, porta 55482, TZ do host).
- tsc --noEmit -p tsconfig.build.json: limpo. eslint e prettier: limpos nos arquivos tocados.
- Mutantes (um por vez): M1 origem de outro vinculo MORTO; M2 sem limite 31 MORTO; M3 HE50 sem dias MORTO. Arquivos restaurados.

## Decisoes fora do contrato
- HE50, HE100 e DSR_HE recebem os mesmos dias com hora extra (snapshot nao separa dia util de folga).
- AFASTAMENTO_EMPRESA e SALARIO_MATERNIDADE: origens vazias (snapshot de afastamento nao traz id).
- Origens de FERIAS, TERCO_FERIAS e ABONO_FERIAS: ausencias FERIAS do periodo, carregadas via ponto.carregarAusencias.
- Origens calculadas sem try/catch: funcao pura, sem falha esperada.

## NAO verificado
- Suite de e2e vizinha (folha-holerite, folha-calculo, folha-consolidacao) nao rodada, por regra da maquina. Risco: asserts de holerite que comparem verbas inteiras.
- Origem AUSENCIA de FERIAS sem teste e2e (so unit).
- Testes em outros fusos nao rodados (regra: um fuso).
- Nao rodei revisor sonnet (exigido pelo contrato).
- Migration nao aplicada em banco de dev/producao.

## Rodada 2 (revisao: sem ALTA; MEDIA tratadas)
- N+1 removido: ausencias carregadas 1x por calculo (carregarAusencias em lote, estaAtivo(FERIAS) 1x). Teste: mock chamado 1 vez com 2 vinculos.
- Origem informativa: a consulta de ferias roda antes do loop, na mesma tx (se falhar, a tx aborta: sem try em I/O). Montagem de origens (origensDaVerba) em try/catch: falha grava origens NULL (Prisma.DbNull) e loga aviso sem eco de dado; valores da folha inalterados. Teste: origensDaVerba forcada a lancar, liquido e verbas iguais.
- Filtro de ferias extraido para funcao pura feriasDoVinculo (tipo FERIAS + vinculo da linha, so id/inicio/fim).
- diasComHe documentado em entrada.ts como informativo: pode divergir de minutosHe50/100 quando classificarHorasComConvencao reclassifica os minutos.
- Testes novos: origens-verba.spec (feriasDoVinculo: licenca fora, outro vinculo fora); calculo.service.spec (1 consulta por lote; falha de origens).
- e2e folha-origens 5/5: ferias do mesmo vinculo (AUSENCIA com id), ferias de outro vinculo (ausente), HE50, NULL, outro escritorio 404.
- Mutantes (um por vez, origens-verba.spec): sem filtro tipo FERIAS MORTO; sem filtro de vinculo MORTO. Restaurados.
- Vizinhos: folha-calculo 8/8, folha-holerite 23/23 (e2e). Unit: origens-verba 11/11, calculo.service 1016/1016, consolidacao-ponto 22/22, entrada 7/7, holerite-mapa 10/10.
- tsc, eslint, prettier limpos nos arquivos tocados. Postgres descartavel 55484 removido, porta sem listener. TZ do host, um fuso.
- Sem commit.

## NAO verificado (rodada 2)
- Front: nenhum teste de tela tocado; contrato de holerite no front nao verificado.
- Fusos alternativos: nao rodados (regra: um fuso).
- Revisor sonnet: nao rodado nesta rodada.
