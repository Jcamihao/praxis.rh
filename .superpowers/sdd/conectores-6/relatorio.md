# Relatorio: conectores-6 (Folha enxerga Afastamento do DP)

Data: 2026-12-16. Branch feat/folha-le-afastamento-dp. Nada commitado.

## Arquivos
- backend/src/folha/competencias.service.ts: fontesDeAfastamento le Afastamento do DP (so com modulo DP ligado), lerAfastamentosDp, comFontes (dedupe: licenca de origem sai, afastamento entra), registrarAnterior.
- backend/src/folha/competencias.service.spec.ts: 6 testes novos (cindimento igual a licenca, dedupe, DP desligado, aberto, outro vinculo, auditoria LEU).
- backend/test/folha-afastamento-dp.e2e-spec.ts (novo): 3 testes em Postgres 16 descartavel.

## Numeros
- Unit competencias.service.spec.ts: 31/31 verde (TZ=UTC).
- competencias + regras/afastamentos.spec.ts: 48/48 verde em UTC, America/Sao_Paulo, Asia/Tokyo.
- e2e folha-afastamento-dp: 3/3 verde. Postgres efemero porta 55437, removido, porta sem listener.
- tsc --noEmit -p tsconfig.build.json: limpo. eslint e prettier --check nos 3 arquivos: limpos.

## Mutantes (um por vez, competencias.service.spec.ts)
- inverter dedupe: MORTO (6 falhas)
- ler Afastamento com DP desligado: MORTO (1 falha)
- fim nulo = 1 dia: MORTO (1 falha)
Sobreviventes: 0.

## Decisoes fora do contrato
- Afastamento aberto vira fim = fim da competencia no snapshot e na lista de ausencias.
- Afastamento com fim antes da competencia so entra em anteriores (prorrogacao), nao na lista do mes.
- Lista de ausencias ganha entradas tipo LICENCA com id do Afastamento; categoria vem do mesmo mapa.
- Sem migration, sem tabela nova.

## NAO verificado
- Auditoria LEU Afastamento no e2e (coberta so no unit).
- Suite completa de e2e e demais specs de folha: nao rodadas (so arquivos tocados).
- RLS de escrita: so leitura testada.
- Mutantes nao rodados no e2e.


## Rodada 2 (correcoes-1, 2026-12-16)
- Dedupe: origem LICENCA e ATESTADO sai da folha quando ha Afastamento do DP derivado (constante TIPOS_ORIGEM_DO_DP em regras/afastamentos-dp.ts).
- Aviso: origem maior que o afastamento gera 1 aviso por vinculo ("atestado de origem tem dias fora do afastamento: conferir o lancamento"). Regra: afastamentoCobreOrigem.
- Entrada sintetica do Afastamento extraida para ausenciaDoAfastamento (pura); janela via inicioDaJanela.
- Arquivos: regras/afastamentos-dp.ts (+ .spec.ts, 6 testes), competencias.service.ts/.spec.ts (39 testes), test/folha-afastamento-dp.e2e-spec.ts (9 testes, independentes, RLS com comoOwner).
- Unit competencias.service.spec.ts: 39/39 em UTC, America/Sao_Paulo, Asia/Tokyo. regras/afastamentos.spec.ts 17/17 e afastamentos-dp.spec.ts 6/6 nas tres TZ.
- E2E folha-afastamento-dp: 9/9 nas tres TZ. Postgres 16 descartavel (porta 55437, --memory 384m --cpus 0.5), migrations aplicadas, container removido, porta sem listener.
- tsc -p tsconfig.build.json limpo. eslint e prettier --check nos 5 arquivos tocados: limpos.
- Mutantes (um por vez, unit): (a) ATESTADO fora da constante: MORTO (2 falhas). (b) sem escritorioId no where: MORTO (1). (c) janela sem prorrogacao: MORTO (1). Sobreviventes: 0. Fontes restauradas e conferidas.
- NAO verificado: mutantes (b) e (c) no e2e; suite completa de e2e; RLS de escrita; caminho com PONTO ligado no e2e (coberto so no unit).
