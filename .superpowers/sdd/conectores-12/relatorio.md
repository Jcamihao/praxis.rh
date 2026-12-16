# Relatorio: item 12 (custo e indicadores no Inicio), branch feat/folha-custo-inicio

Data: 2026-12-16. Sem commit. Backend apenas.

## Arquivos
- Novo: backend/src/folha/regras/indicadores.ts (+ .spec.ts): funcoes puras, 9 testes.
- Novo: backend/src/folha/indicadores-folha.service.ts (+ .spec.ts): 6 testes, tx mockada.
- Alterado: backend/src/folha/folha.module.ts (provider e export).
- Alterado: backend/src/inicio/inicio.service.ts (campo custo, papel, FOLHA), .module.ts (importa FolhaModule), .controller.ts (passa papel), .service.spec.ts (+3 testes).
- Novo: backend/test/inicio-custo.e2e-spec.ts: 4 testes HTTP reais.

## Numeros
- Unit: indicadores 9/9, indicadores-folha.service 6/6, inicio.service 13/13.
- e2e inicio-custo: 4/4 (Postgres descartavel, porta 55479, contêiner removido, porta sem listener).
- tsc --noEmit -p tsconfig.build.json: limpo. eslint e prettier --check nos arquivos tocados: limpos.
- Mutantes (um por vez, so o spec afetado): M1 ANALISTA ve custo: MORTO. M2 media trocada por ativosFim: MORTO. M3 HE sem DSR_HE: MORTO. Sobreviventes: 0. Arquivos restaurados (verificado).

## Decisoes fora do contrato
- InicioService.inicio ganhou 3o parametro papel (opcional; ausente = sem custo).
- Absenteismo: se dias uteis diferem entre vinculos da competencia, indicador null (nao chutei).
- Sem limite de empresas: consultas agregadas unicas, sem N+1.
- Rotatividade conta vinculos de todo o escritorio, nao so empresas com folha.
- Desligou exatamente no dia de corte: nao conta como desligado nem como ativo no inicio.
- Leitura de custo no Inicio NAO grava auditoria LEU (custos.service grava). Confirmar com o dono.
- Prisma generate rodou em backend/node_modules, que e link para praxis-wt-develop: o client la foi regenerado com este schema (sem migration nova).

## NAO verificado
- Fusos diferentes (so o da maquina, por regra).
- Suite inteira e e2e vizinhos (por regra).
- Revisao sonnet (ainda nao feita).
- Tela: nenhuma (escopo backend).


## Rodada 2 (2026-12-16, revisao sonnet sem ALTA)

Feito:
1. Auditoria LEU: IndicadoresFolhaService grava auditoria.registrar(tx, ator, 'LEU', 'CompetenciaFolha') so quando ha custo. Tenant com usuarioId (RLS da Auditoria exige). Testes: unit + e2e (ADMIN +1, ANALISTA +0).
2. Estabilidade: snapshot validado (inteiro nao negativo; regras/indicadores.ts lerIndicadoresDoSnapshot). Invalido e ignorado com warn. Falha no custo: InicioService.custoSeguro devolve null com log, Inicio nao vira 500.
3. Absenteismo: denominador = soma de diasUteisMes. diasUteisDoMes removido. 22/(2200)=100; 4/43=930 (teste com dias diferentes).
4. Competencia parcial: custo ganhou empresasNaCompetencia e empresasComFolha (aditivo). DECISAO ABERTA DO DONO: mostrar parcial (atual) ou exigir todas as empresas.
5. papel obrigatorio em InicioService.inicio (specs: so trocado ESC,USR por ESC,USR,'ANALISTA'). CODIGOS_HORA_EXTRA exportado de regras/indicadores.ts. Rotatividade, HE e absenteismo filtrados pelas empresas da competencia.
6. e2e com 2 competencias (ABERTA 2026/12 e FECHADA 2026/10 ignoradas) e rotatividade com desligado na janela (v2) e na borda (v3, nao conta): 6667 bps.

Mutantes (um por vez, e2e inicio-custo):
- M1 sem filtro de estado: MORTO (1 falha / 5)
- M2 orderBy asc: MORTO (1 falha / 5)
- M3 codigo so HE100: MORTO (1 falha / 5)
- Mutantes da rodada 1 nao reexecutados.
- Observacao: unit com mock nao mata M1/M2/M3 (mock ignora where/orderBy). Quem mata e o e2e.

Numeros (2026-12-16):
- Unit: regras 11/11, indicadores-folha.service 9/9, inicio.service 14/14.
- e2e inicio-custo: 5/5 (Postgres descartavel porta 55480, contêiner removido, porta sem listener).
- tsc limpo; eslint e prettier limpos nos tocados (1 erro de cast corrigido com eslint --fix).

NAO verificado:
- Fusos diferentes (regra da maquina: um fuso).
- Suite inteira e e2e vizinhos.
- Revisao sonnet da rodada 2 (nao pedida nesta rodada).
- Front com campo custo aditivo.
- DSR_HE duplicado no motor (revisor pediu conferir; nao feito).
- Competencia parcial: decisao do dono.
