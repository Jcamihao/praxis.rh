# Relatorio conectores-10: folha no Inicio + pendencia FOLHA_ATRASADA

Branch feat/folha-inicio-atrasada (sem commit). Backend apenas.

## Arquivos
- backend/src/folha/regras/prazo-folha.ts (+ .spec): funcoes puras (competenciaAnterior, quintoDiaUtil, folhaAtrasada)
- backend/src/folha/resumo-folha.service.ts (+ .spec): resumo por empresa, teto 50 no Inicio
- backend/src/folha/folha.module.ts: exporta ResumoFolhaService
- backend/src/inicio/inicio.service.ts (+ .spec), inicio.module.ts: campo folha (so com FOLHA ligada)
- backend/src/lembretes/pendencias/fontes/fonte-folha-atrasada.ts (+ .spec): origem FOLHA_ATRASADA, chave FOLHAATR:<empresa>:<ano>-<mm>
- backend/src/lembretes/pendencias/tipos.ts, lembretes.module.ts: registro da origem
- backend/prisma/migrations/20261220100000_pendencia_folha_atrasada: CHECK de origem com as 10 origens
- backend/test/inicio-folha.e2e-spec.ts

## Numeros
- Unit (7 specs afetadas) em TZ=UTC, America/Sao_Paulo, Asia/Tokyo: verde (12, 15, 5, 6, 7, 17, 21 testes).
- tsc --noEmit -p tsconfig.build.json: limpo. prettier --check e eslint nos arquivos tocados: limpos.
- e2e (Postgres 16 descartavel, porta 55472): inicio-folha 4/4; painel-inicio 23/23; painel-inicio-consultas 2/2; folha-consolidacao 5/5; lembretes 20/20; lembretes-avisos 6/6; configuracao-lembretes 3/3; serial lembretes-rls 9/9; folha-rls 18/18.
- Contêiner removido, porta 55472 sem listener.

## Mutantes (um por vez)
- M1 > trocado por >= em folhaAtrasada: MORTO (prazo-folha.spec, resumo-folha.service.spec).
- M2 fonte sem filtro FOLHA: MORTO (fonte-folha-atrasada.spec).
- M3 FECHADA tratada como atrasada: MORTO (prazo-folha.spec, resumo-folha.service.spec).
- Sobreviventes: 0. Equivalentes: 0.

## Decisoes fora do contrato
- resumoPorEmpresa devolve { empresas, truncado } (flag de truncado pedida na revisao), nao array puro.
- Cada item traz tambem prazo (usado como venceEm da fonte) e limite parametrizavel (Inicio 50, fonte 200).
- "Empresa ativa" = tem vinculo com dataDesligamento null (o modelo nao tem flag de arquivada).
- Sem auditoria de leitura: resumo le so nome de empresa e estado de competencia, nenhum dado de pessoa.
- Testes escritos junto com o codigo (nao houve rodada FAIL antes do codigo).
- venceEm = 5o dia util (pode ser data passada para empresa atrasada, como pede o contrato).

## NAO verificado
- Revisor sonnet nao rodou (passo do contrato, depois).
- Regra do 5o dia util depende de validacao com o contador antes de producao.
- Teste de virada do prazo no e2e usa o relogio real (comparacao com hoje).
- Repeticao 15/30 de testes intermitentes nao feita.
- Demais e2e do repo (dp-pendencias etc.) nao rodados.
- Front fora de escopo (listas de origem do front nao alteradas).
- Migration nao aplicada em banco de dev.


## Rodada 2 (revisao sonnet)

Regra do dono (vale daqui em diante): testes so em um fuso (padrao da maquina, America/Sao_Paulo -03) e so dos arquivos criados ou alterados. Nao rodei os 3 fusos, nem e2e vizinhos, nem suites inteiras.

### Feito
- ALTA e2e: relogio fixo via RELOGIO (criarApp(relogio) em test/auth-fixtures.ts, parametro opcional). Asserts de prazo e atrasada em datas fixas: 04/12 (ninguem atrasado), 07/12 no dia do prazo (nao atrasado), 08/12 (ABERTA e SEM_COMPETENCIA atrasadas, FECHADA nunca). Prazo literal 2026-12-07.
- Mutante >= no e2e: MORTO (1 falha, 5 passam). Restaurado e confirmado por comparacao.
- MEDIA fonte: FonteFolhaAtrasada recebe RELOGIO (lembretes/relogio), igual ao modulo. Spec fixa a data: hoje 2026-12-08 (Sao Paulo, mesmo com UTC 02:30 do dia 8), venceEm 2026-12-07, chave FOLHAATR:emp1:2026-11. FonteMestreIncompleto nao foi tocada.
- MEDIA dias nao uteis: janela do mes inteiro coberta (teste: where dia gte 2026-12-01, lte 2026-12-31). Testes de feriado nos dias 1 e 2 (prazo vai para 09/12) e feriado no dia 31 (nao muda o prazo).
- MEDIA reuso: anoMesDe e primeiroDiaDoMes em prazo-folha.ts; resumo-folha.service.ts nao divide mais a string de hoje; competenciaAnterior reusa anoMesDe.

### Pendencias registradas (nao feitas aqui)
- Limite de 200 empresas na coleta da fonte: coleta vira completa=false e o motor nao resolve nada da origem. Limitacao aceita, registrada.
- Front pendente (fora deste item): destino-pendencia.ts, pendencia.ts e secao-sugeridos-dp.ts nao conhecem FOLHA_ATRASADA. Fica para o fim.
- RISCO DE MERGE: 20261220100000_pendencia_folha_atrasada refaz o CHECK com 9 origens antigas + FOLHA_ATRASADA; a do item 4 (20261220121000_pendencia_teto_he, branch feat/folha-teto-he) refaz com 9 antigas + FOLHA_TETO_HE. A ultima a rodar apaga a origem da outra. Correcao planejada: migration de merge com as 11 origens e timestamp maior que 20261220121000, feita no merge. NAO criada agora.

### Numeros desta rodada (fuso -03)
- Unit: prazo-folha 17/17; resumo-folha 6/6; fonte-folha-atrasada 7/7; inicio.service 12/12.
- tsc --noEmit -p tsconfig.build.json: limpo. prettier --check e eslint nos arquivos tocados: limpos.
- e2e inicio-folha: 6/6. Postgres descartavel na porta 55474 (sem listener antes e depois), contêiner parado; migrations aplicadas nele.

### NAO verificado nesta rodada
- Demais e2e vizinhos (inicio existentes, folha-consolidacao, lembretes, serial lembretes-rls e folha-rls) NAO rodados de novo nesta rodada, por regra do dono. Rodaram na rodada 1, antes destas mudancas.
- Outros fusos (UTC, Tokyo): nao rodados, por regra do dono.
- Revisor sonnet da rodada 2 nao rodou.
- Regra do 5o dia util depende de validacao com o contador.
