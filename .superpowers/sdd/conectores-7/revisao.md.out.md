# Revisão item 7 (sonnet, só leitura, nada rodado)

## ALTA
Nenhuma.

## MÉDIA
- calculo.service.ts:~295 (prepararLinha): `throw new Error('escala do vinculo indisponivel')` é Error cru. Antes só rodava no calcular; agora a estimativa alcança isso: 500 (contrato: nunca 500). Correção: em estimarLinha/service trocar por UnprocessableEntityException ou capturar e virar aviso.
- regras/estimativa-reflexo.ts:48-57: sinal misto. DSR = pagamento (HE − FALTA), mas VT e INSS são DEDUCAO (valor do desconto). Falta cai: DSR delta negativo = paga menos; INSS/VT delta negativo = desconta menos (efeito líquido positivo). Leitor pode confundir. Correção: documentar na resposta/contrato, ou normalizar tudo como efeito no líquido (negar VT/INSS).
- e2e estimativa: asserções fracas. Só `<0` para DSR/INSS e VT 0; nenhum valor exato. Mutante "DSR sem DSR_HE", "INSS usa só um código" ou "delta com ×2" sobrevive no e2e (só a regra pura cobre). Correção: um e2e com valores esperados fixos (salário 5.000,00, tabela 2026).
- Sem e2e de FERIAS e de LICENCA/ATESTADO/OUTRO (avisos fixos, sem decifrar espécie). Ponto de segurança/saúde sem prova de integração: um mutante que decifra espécie ou devolve outro texto sobrevive. Correção: e2e de LICENCA (competencias [] e aviso exato, resposta sem espécie/CID) e de FERIAS.
- Sem teste: 404 sem FOLHA (estimativa-reflexo.service.ts:73), limite 12 (l.110), caso misto (uma competência FECHADA + uma ABERTA com consolidação), 409 de origem != PEDIDO. Mutante "remove checagem de FOLHA" sobrevive.

## BAIXA
- service:151,173: diasAfetados = dias corridos do trecho (inclui sáb/dom/feriado), enquanto faltas contadas = só dias úteis (regra:31). Sex–seg dá diasAfetados 4 e 2 faltas. Correção: documentar, ou contar úteis.
- service:99: mestre checado antes do tipo: LICENCA sem mestre = 422 em vez do aviso. Aceitável; documentar.
- service:177: LEU só se estimou algo; decifra salário (vigencias) em chamada que gera só avisos? Não: avisos puros não chegam a decifrar. Ok.
- controller:15: @Papeis('ADMIN','ANALISTA') é redundante (enum só tem os dois) mas inofensivo e protege se surgir papel novo. Manter.
- Pedido de FERIAS: FERIAS desligado não bloqueia a rota (só FOLHA exigida); pedidos só existem com FERIAS; risco desprezível.
- Inferência de salário: DSR_FALTA delta com diasAfetados conhecido permite derivar salário (≈ delta×30/dias). Aceitável: ADMIN/ANALISTA já leem salário na Folha. Risco só se o papel fosse mais restrito no futuro. Registrar como limitação aceita.

## Sem problemas em
1. Acesso: APP_GUARD global CsrfGuard + JwtAuthGuard + PapeisGuard (auth.module.ts:28-30); @Papeis na classe (controller:15); 401 sem token. escritorioId e usuarioId só do token (controller:27); corpo ignorado. Pedido buscado com where id+escritorioId + RLS via tenant.run (service:76); outro escritório = 404 (e2e:278). FOLHA desligada = 404 (service:73). Estado: só PEDIDA (service:91) e origem PEDIDO, senão 409 (e2e:282).
2. Colisão de rota: pedidos-ausencia.controller tem 'pedidos' (POST/GET) e ':id/aprovar|recusar|desfazer-decisao'. 'pedidos/:id/estimativa-reflexo' tem 3 segmentos, sem conflito; ParseUUIDPipe evita captura. Ordem de controllers no módulo irrelevante.
3. Não grava: estimarLinha só findFirst; prepararLinha só leituras (carregarVinculos, carregarEscalas, mestre, vigencias, convencoes.resolver, adiantamentos). Única escrita: auditoria LEU (service:178), uma por chamada. e2e:66-72 conta folhaLinha, folhaVerba, consolidacaoVinculo e auditoria não-LEU antes/depois.
4. Refactor snapshotDaConsolidacao: diff idêntico ao bloco original (mesmas 2 validações, mesmo filtro de pendencias, mesmas mensagens, mesma ordem: valida todos os snapshots antes de resolver tabelas e preparar linhas). Parâmetro novo opcional; sem ele consolidado === snapshot, minutosExtras idem. calcular() inalterado em transação, ordem e erro.
5. Saúde: LICENCA/ATESTADO/OUTRO retornam antes de qualquer cálculo (service:115) com texto fixo; nenhum campo de espécie/CID/categoria lido (select l.78-85 só tipo/datas/situação/origem/vinculoId). FALTA e FERIAS usam só tipo e datas.
6. Vazamento: resposta = {ano, mes, diasAfetados, 3 deltas} + avisos de texto fixo. Sem salário, base, verba absoluta, líquido, nome ou CPF. Cache-Control no-store. e2e:246 tem regex defensivo.
7. Competências: mesesDoIntervalo divide por mês civil (spec cobre virada); FECHADA só aviso; sem competência aberta = aviso; sem consolidação = aviso; limite 12 = 422 legível; hipótese aplicada ao mês certo (dias do trecho). Clean Code/SOLID: regra pura em regras/, service sem lógica de motor.

## NÃO verificado
Nada executado (somente leitura). 403 por outro papel (enum só tem ADMIN/ANALISTA, inatingível). Valores numéricos reais do motor (deltas exatos). convencoes.resolver e carregarVinculos assumidos só-leitura pelo nome/grep (sem escritas nos arquivos conferidos; ponto-leitura.ts não lido inteiro). Comportamento em dias de feriado/escala não padrão. Concorrência.
