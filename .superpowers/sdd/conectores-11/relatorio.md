# Item 11 (conectores): calendario de obrigacoes + OBRIGACAO_VENCENDO

Branch feat/folha-obrigacoes. Nada commitado.

## Arquivos
- backend/src/folha/regras/obrigacoes.ts (+ .spec.ts): regra pura, vencimento com dia util anterior.
- backend/src/folha/obrigacoes-tabela.ts: leitura da TabelaLegal OBRIGACOES (vigencia por data).
- backend/prisma/migrations/20261219130000_tabela_obrigacoes: carga FGTS (dia 20), DCTFWeb (dia 15), aviso de ferias (30 dias antes do gozo).
- backend/prisma/migrations/20261219140000_pendencia_obrigacao_vencendo: CHECK de origem com as 9 origens existentes + OBRIGACAO_VENCENDO.
- backend/src/lembretes/pendencias/fontes/fonte-obrigacao-vencendo.ts (+ .spec.ts); tipos.ts; lembretes.module.ts.
- backend/src/inicio/inicio.service.ts: campo obrigacoes (null sem FOLHA). inicio.service.spec.ts: opcao folha no mock + 2 testes.
- backend/test/obrigacoes.e2e-spec.ts.

## Numeros
- obrigacoes.spec: 15/15 verdes.
- fonte-obrigacao-vencendo.spec: 8/8 verdes.
- inicio.service.spec: 12/12 verdes.
- obrigacoes.e2e-spec: 5/5 verdes. Postgres descartavel na 55476 (postgres:16-alpine, 384m, 0.5 CPU), migrations aplicadas. Contêiner removido, porta sem listener.
- tsc --noEmit -p tsconfig.build.json: limpo (antes dos ajustes finais nos specs).
- eslint: limpo nos arquivos tocados. prettier: corrigido.

## Decisoes fora do contrato
- Chave do aviso de ferias: OBRIG:<empresa>:AVISO_FERIAS:<ausenciaId>. Chave por mes colidiria entre duas ferias do mesmo mes.
- Inicio lista so obrigacoes mensais do mes de hoje. Aviso de ferias fica fora do inicio.
- Janela: vencimento de hoje ate hoje + 7. Vencido nao entra.
- Competencia FECHADA da referencia da empresa bloqueia a obrigacao mensal dela.
- Schema nao tem "empresa ativa": uso todas as empresas do escritorio.
- Tabela: zero ou duas linhas vigentes = nenhuma obrigacao (falha fechada). Entradas invalidas sao descartadas.

## NAO verificado
- Mutantes (M1 antecipa para dia util posterior; M2 fonte sem filtro de FOLHA; M3 janela 7 para 8): NAO rodados. Load da maquina em 9 a 12 (outros processos), regra WSL manda parar acima de 3.
- Revisor sonnet: nao rodou.
- graphify update: nao rodou (mesmo motivo de carga).
- Testes de outros fusos: nao rodados (regra: um fuso so).
- e2e vizinhos (painel-inicio, lembretes): nao rodados (regra).
- Datas da tabela: conferir com o contador antes de producao.

## Rodada 2 (revisao sonnet)

Aplicado:
- (a) Vinculo ativo: fonte consulta so empresa com vinculo sem dataDesligamento (mesmo criterio de resumo-folha, feat/folha-inicio-atrasada). Teste unit captura o where; e2e: empresa sem vinculo (escritorio D) nao gera.
- (b) FECHADA bloqueia so FGTS do mes de referencia. DCTFWeb e aviso de ferias seguem. Testes unit (DCTFWeb gera com FECHADA; FGTS some).
- Media: dias nao uteis agora cobrem [1o dia do mes - 10, ultimo dia do mes] (janelaDiasNaoUteis). Teste: hoje 28/12, feriado 15/12 -> DCTFWeb 14/12.
- e2e: listar 2x nao duplica chave OBRIG:<empresa>:FGTS:2026-11 (count = 1); retificacao com vigencia nova tambem mantem 1.
- Parse: codigo repetido e entrada invalida viram aviso (log); codigo fora de /^[A-Z][A-Z_]*$/ (sem ':') descartado. parse foi para obrigacoes-parse.ts.
- Referencia +1 removida da janela (so -1 e 0). diaUtilAnterior com limite de 31 dias (falha alto).
- Sobreposicao de vigencias: log de aviso; continua falha fechada (lista vazia).
- inicio: uma transacao so (FOLHA + obrigacoes juntos). Import reordenado.

Verificado (Rodada 2, 2026-12-16):
- unit: obrigacoes.spec 16/16, obrigacoes-parse.spec 5/5, fonte 11/11, inicio.service 12/12.
- e2e obrigacoes: 7/7 (Postgres descartavel 55477, removido, porta livre). prisma generate feito.
- tsc --noEmit -p tsconfig.build.json limpo. eslint e prettier --check limpos nos tocados (1 unused import corrigido depois, spec revalidado no lint: sem mais erro).
- Mutantes (um por vez, restaurados, conferido com grep):
  - M1 dia util POSTERIOR: MORTO (9 falhas).
  - M2 fonte sem filtro FOLHA: MORTO.
  - M3 janela 7 para 8: MORTO.
  - M4 FECHADA bloqueando DCTFWeb: MORTO.
  - M5 sem filtro de vinculo ativo: MORTO.

Decisoes aceitas (nao reabrir):
- Ferias com menos de 30 dias de aviso nunca geram pendencia (vencido nao entra).
- Reprogramar ferias depois de resolvida nao gera novo alerta.
- Chave de ferias por ausenciaId (nao por mes).

Fica para o fim / outro item:
- Front sem OBRIGACAO_VENCENDO: frontend/.../dp/dominio/pendencia.ts (ORIGENS e rotulos), destino-pendencia.ts, secao-sugeridos-dp.ts. Precisa rotulo, icone e destino null antes do deploy.
- RISCO DE MERGE do CHECK de origens: 20261219140000 aqui com 10 origens. Itens 4 (FOLHA_TETO_HE) e 10 (FOLHA_ATRASADA) refazem o mesmo CHECK. Migration de merge com 12 origens: DOCUMENTO_VENCENDO, ATESTADO_SOMA, AFASTAMENTO_PRAZO, CHECKLIST_PASSO_VENCIDO, ASO_VENCENDO, ASO_RETORNO, CAT_PRAZO, AUSENCIA_EM_FERIAS, FOLHA_MESTRE_INCOMPLETO, OBRIGACAO_VENCENDO, FOLHA_TETO_HE, FOLHA_ATRASADA. Quem junta por ultimo faz (dono).
- Conflitos mecanicos previstos: tipos.ts, lembretes.module.ts, inicio.service.ts, ORIGENS do front.

NAO verificado (Rodada 2):
- graphify update: nao rodou.
- Outros fusos: nao rodados (regra: um fuso so).
- e2e vizinhos: nao rodados (regra).
- Commit: nao feito.
