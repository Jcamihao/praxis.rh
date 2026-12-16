# Revisao item 10 (sonnet, so leitura)

## ALTA
- backend/prisma/migrations/20261220100000_pendencia_folha_atrasada/migration.sql:5 e (feat/folha-teto-he) 20261220121000_pendencia_teto_he/migration.sql:5: cada CHECK lista so as origens que conhecia. Esta: 9 antigas + FOLHA_ATRASADA (sem TETO_HE). Teto: 9 antigas + FOLHA_TETO_HE (sem ATRASADA). Rodam em ordem de timestamp: a do teto roda por ultimo e remove FOLHA_ATRASADA. Depois do merge, INSERT de PendenciaRegra com origem FOLHA_ATRASADA falha (23514) e o motor quebra em producao. Correcao: migration de merge (timestamp > 20261220121000) com DROP + ADD das 11 origens (9 + FOLHA_ATRASADA + FOLHA_TETO_HE); ou a segunda branch a mergear refaz o CHECK com tudo. Mesmo risco vale para qualquer origem nova futura (5 branches folha-* ja carregam a do teto). Teste de guarda sugerido: spec/e2e que cada valor de ORIGENS_PENDENCIA insere em PendenciaRegra.
- backend/test/inicio-folha.e2e-spec.ts:41 e :195: relogio real. hoje fixo no load do modulo; asserção `aberta.atrasada === (hoje > prazo)` compara resposta com a propria resposta (prazo vem do corpo): tautologia. Mutante `>=` sobrevive no e2e (so mata se rodar exatamente no dia do prazo); resultado depende do dia da execucao, e corrida na meia-noite. Correcao: criarApp com overrideProvider(RELOGIO) fixo (Inicio ja injeta RELOGIO, inicio.module.ts:19) em dia depois do prazo e outro no dia do prazo; asserir prazo literal e atrasada true/false.

## MEDIA
- backend/src/lembretes/pendencias/fontes/fonte-folha-atrasada.ts:157: `hojeEmSaoPaulo(new Date())` fixo; lembretes.module.ts ja provê RELOGIO. Sem relogio injetado nao ha teste do candidato por data (spec :99 so confere regex). Mesmo padrao de fonte-mestre-incompleto.ts:30 (consistente, mas debito). Correcao: injetar RELOGIO e testar atrasada/no-prazo por data fixa.
- backend/src/folha/resumo-folha.service.ts:103-105: diasNaoUteis consultado com ocorrencia = dia 1 (cobre dia 1 ate +30): suficiente para o 5o dia util, OK; mas consulta roda mesmo com lista vazia e teste nao cobre mes de 31 dias/borda. Baixo risco.
- frontend/src/app/funcionalidades/dp/dominio/destino-pendencia.ts:56 (switch por origem): FOLHA_ATRASADA nao tratada; fora de escopo, mas listar no handoff para a tarefa de front (senao cai em default/erro de tipo). Nao verifiquei o arquivo na worktree (caminho do front so visto via grep).
- Inicio e fonte usam limites diferentes (50 vs 200) com a mesma funcao: ok, mas a fonte truncada marca completa=false e o motor nao resolve nada da origem: com >200 empresas ativas uma folha fechada nunca fecha a pendencia. Limitacao aceita? Registrar.

## BAIXA
- resumo-folha.service.ts:84: split de hoje duplica competenciaAnterior; extrair AnoMes de hoje em prazo-folha.ts.
- relatorio: testes escritos junto do codigo, sem rodada FAIL (aceito, mutantes M1-M3 mortos).
- resumo-folha.service.ts:89: "ativa" = vinculo com dataDesligamento null, mesmo criterio de dp/aso.service.ts:327 (coerente). Vinculo com desligamento futuro conta como ativo. Empresas sem vinculo ativo ficam fora do resumo e da pendencia (documentado no relatorio).

## Sem problemas em
- prazo-folha.ts:10-43: 5o dia util (Date.UTC, getUTCDay, sem horario; fim de semana + nao uteis; sabado/domingo, janeiro, bissexto, virada dez->jan via competenciaAnterior:12 cobertos no spec). hoje > prazo estrito (:42). Competencia = mes anterior do dia civil de Sao Paulo (hojeEmSaoPaulo), nao UTC.
- inicio.service.ts:71-73: sem FOLHA = null e resumo nao chamado (teste spec cobre). Uma query por empresas (findMany com select aninhado, take limite+1, orderBy nome), sem N+1; truncado = linhas>limite. escritorioId do ator + tenant.run (RLS). ANALISTA/ADMIN iguais (sem checagem de papel). Sem dado sensivel.
- Fonte: chave FOLHAATR:<emp>:<ano>-<mm>, venceEm = prazo, titulo so nome de empresa via tituloDaPendencia, so com FOLHA (:151-154), completa = !truncado.
- Migration: preserva as 9 origens da migration 20261219120000. Registro em tipos.ts:11 e lembretes.module.ts (provider + factory + inject, ordem consistente). Unico outro lugar do backend que lista origens: tipos.ts.
- GET /inicio: campo extra, mock existente com default folha=false: testes antigos sem mudanca de expectativa.

## NAO verificado
- Nada executado (so leitura). Migration nao aplicada. Frontend nao aberto. Ordem real de aplicacao das migrations apos merge inferida pelos timestamps. Mutantes alem de M1-M3 nao testados.
