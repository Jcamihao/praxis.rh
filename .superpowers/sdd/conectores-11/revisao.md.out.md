# Revisao item 11 (sonnet, leitura)

## ALTA
- (nenhuma bloqueante)

## MEDIA
- folha/obrigacoes-tabela.ts:38-41 (Inicio): intervalo de dias nao uteis = hoje-10..hoje+60. Dia 31, DCTFWeb (raw dia 15) em feriado: o feriado fica fora do intervalo, mostra 15 em vez de 14. Correcao: usar [primeiro dia do mes - 10, fim do mes].
- fonte-obrigacao-vencendo.ts:94-99: gera FGTS/DCTFWeb para TODA empresa do escritorio, inclusive sem vinculo (ruido; "empresa ativa" nao existe no schema). Correcao: so empresas com vinculo sem desligamento (ou com CompetenciaFolha); registrar como decisao aberta ao dono.
- fonte-obrigacao-vencendo.ts:146 + comentario 30: FECHADA bloqueia TODA obrigacao mensal (DCTFWeb tambem), contrato dizia so FGTS. Semantica duvidosa (fechar folha nao = guia paga). Sem teste de DCTFWeb com FECHADA. Correcao: decidir com o dono; documentar no relatorio; teste explicito.
- Frontend nao conhece OBRIGACAO_VENCENDO: frontend/.../dp/dominio/pendencia.ts:10 (ORIGENS + Record de rotulos linha ~58), destino-pendencia.ts:56, secao-sugeridos-dp.ts:43. Backend ja devolve a origem. Correcao: item de front (rotulo, icone, destino null) antes do deploy.
- Merge CHECK: migration 20261219140000 faz DROP/ADD de "PendenciaRegra_origem_check" com 9 origens + OBRIGACAO_VENCENDO (lista confere com a anterior 20261219120000: OK). Itens 4 (FOLHA_TETO_HE) e 10 (FOLHA_ATRASADA) fazem o mesmo; a ultima a rodar apaga as outras. Principal: criar migration de merge (timestamp maior que todas) com 12 origens: DOCUMENTO_VENCENDO, ATESTADO_SOMA, AFASTAMENTO_PRAZO, CHECKLIST_PASSO_VENCIDO, ASO_VENCENDO, ASO_RETORNO, CAT_PRAZO, AUSENCIA_EM_FERIAS, FOLHA_MESTRE_INCOMPLETO, OBRIGACAO_VENCENDO, FOLHA_TETO_HE, FOLHA_ATRASADA. Tambem conflitos mecanicos: tipos.ts (ORIGENS_PENDENCIA), lembretes.module.ts (import, providers, factory params, array, inject), inicio.service.ts (obrigacoes no retorno), frontend ORIGENS.

## BAIXA
- obrigacoes-tabela.ts:28: duas vigencias sobrepostas (retificacao sem fechar a anterior) => lista vazia silenciosa. Falha fechada ok, mas sem aviso. Correcao: log de aviso.
- obrigacoes.ts:28-35: codigos duplicados na tabela geram chave duplicada; codigo com ":" quebra formato da chave. Correcao: dedupe e validar /^[A-Z_]+$/ no parse.
- obrigacoes.ts:123-127: while sem limite. Termina (lista finita + fim de semana), mas sem guarda. Correcao: opcional, limite 366.
- fonte-obrigacao-vencendo.ts:100,134: referencias [-1,0,1]: +1 nunca cai na janela (codigo morto); 0 so serve para dia<=7. Correcao: [-1,0].
- inicio.service.ts:37-46: segunda tenant.run so para obrigacoes (2 transacoes). Correcao: juntar ao primeiro run.
- inicio.service.ts:3: import de obrigacoes-tabela antes de comum/iniciais (ordem). Correcao: reordenar.
- Ferias com menos de 30 dias de aviso nunca geram pendencia (vencido nao entra). Aceitar e documentar.
- Chave AVISO_FERIAS por ausenciaId: boa decisao (unica por ferias, estavel na reprogramacao). Reprogramar apos resolvida nao realerta: limitacao aceita.

## Confere (arquivo:linha)
1. obrigacoes.ts:103-117 dataBruta: Date.UTC(ano, mes 1-based, dia) = mes seguinte; dezembro vira janeiro (spec:58). 20/12/2026 -> 18 (spec:28), 18 nao util -> 17 (spec:34), 30 dias antes de 2027-02-01 -> 2027-01-01 / 2026-12-31 (spec:66,76). Datas so AAAA-MM-DD via numeroDoDia/somarDias UTC, sem fuso.
2. Migration 20261219130000: so INSERT, sem GRANT/RLS novo (herdados de 20261211010000: SELECT ao app, RLS com escritorioId NULL visivel). id texto fixo, unique (tipo,de) respeitado, parametros {obrigacoes:[...]}. obrigacoes-tabela.ts:18-28: vigente por de<=hoje e (ate null ou >=hoje); take 2; vazio/0/2 linhas/parametros invalidos => [] sem 500 (parseObrigacoes descarta).
3. tipos.ts e lembretes.module.ts completos. Nenhum outro ponto backend lista origens (grep).
4. Janela hoje..hoje+7 (obrigacoes.ts:45), vencida nao entra; sem FOLHA => {[],completa:true} (fonte:87,76); ferias so PREVISTA, vinculo sem desligamento, filtro escritorioId + tenant.run (RLS); LIMITE 200 => completa=false; titulo so rotulo + data. N+1: nao ha (6 consultas fixas). Faixa de gozo (fonte:206-208) correta.
5. Inicio: folha ligada via estaAtivo; null sem tocar TabelaLegal (spec:134); data vem de hojeEmSaoPaulo(relogio). Campo extra nao quebra (painel-inicio e2e checa campos, nao body inteiro; nao rodado).
6. Testes. Mutantes (nao rodados), previsao:
 - M1 posterior em vez de anterior: MORTO (spec:28 espera 18, daria 21).
 - M2 fonte sem filtro FOLHA: MORTO (unit: tx={} estoura TypeError; e2e sessao B).  Fraco: o unit mata por erro, nao por asserção de vazio; e o "leu" (spec:140) assere true, nome enganoso.
 - M3 janela 8: MORTO (spec obrigacoes:137 limite 24).
 - Sobreviveriam: remover MARGEM_GOZO_DIAS; referencia +1; bloqueio FECHADA para DCTFWeb; limite 200 (sem teste de truncado/completa=false); duas vigencias sobrepostas; gozo REGISTRADA/desligado (so e2e indireto); chave de ferias nao duplica ao rodar 2 vezes.
 - e2e:220 retificacao: prova calendario novo e 1 FGTS, mas NAO prova nao duplicar em chave estavel (nao roda o motor 2 vezes nem compara chave; a chave muda de 18 para 17 no vencimento, nao no mes, entao falta assert de contagem em PendenciaRegra). Correcao: chamar /lembretes/sugeridos 2x e contar linhas PendenciaRegra com chave OBRIG:*:FGTS:2026-11.
 - Clean Code/SOLID: regra pura em folha/regras, fonte pura separada (candidatosDeObrigacoes), bom. obrigacoes.ts mistura parse, calculo, janela (~170 linhas): separar parse em arquivo. ler() da fonte longa (40 linhas).

## NAO verificado
- Nada executado (testes, tsc, eslint, mutantes, docker).
- Comportamento real do motor com chave duplicada ou ausencia de resolucao (so li a fonte).
- Semantica de dias nao uteis margin (MARGEM_DIAS) de diasNaoUteisDoEscritorio apenas inferida.
- Estados de Ausencia alem de PREVISTA/REGISTRADA; cancelamento (nao li o fluxo de cancelar).
