# Revisão do item 7 (estimativa de reflexo antes de aprovar). Sonnet, medium. SOMENTE LEITURA, NÃO rode testes. Item de SEGURANÇA (papel, dado de saúde, motor da folha).

Worktree /home/caminhao/coding/praxis-wt-conectores, branch feat/folha-estimativa-reflexo (da develop). Veja git status/diff (não commitado), contrato.md e relatorio.md em .superpowers/sdd/conectores-7/. Responda curto, português, caveman; escreva também em /home/caminhao/coding/praxis-wt-conectores/.superpowers/sdd/conectores-7/revisao.md.out.md.

Verifique com arquivo:linha:
1. PAPEL/ACESSO: rota POST /ausencias/pedidos/:id/estimativa-reflexo no FolhaModule; guards/@Papeis (só ADMIN/ANALISTA, o enum só tem esses dois: então que protege? JwtAuthGuard + papel + FOLHA ligada?); 404 sem FOLHA e para pedido de outro escritório (where por escritorioId do token + RLS); estados do pedido (só PEDIDA?); escritorioId nunca do corpo. Colisão de rota com pedidos-ausencia.controller (prefixo/caminho duplicado, ordem)?
2. NÃO GRAVA: estimarLinha e tudo que chama (prepararLinha, snapshotDaConsolidacao, vigencias etc.) sem escrita; auditoria: só LEU; o refactor do loop de calcular() em snapshotDaConsolidacao preserva EXATAMENTE o comportamento do cálculo real (regressão! compare antes/depois no git diff; transação, ordem, filtros, erro).
3. SAÚDE: LICENCA/ATESTADO/OUTRO não estimados, sem decifrar espécie; nada de espécie/CID/categoria na resposta; avisos de texto fixo; pedido de FERIAS e FALTA usam o quê (tipo/datas apenas).
4. VAZAMENTO FINANCEIRO: só deltas (DSR, VT, INSS) e diasAfetados; nenhum salário, base, verba absoluta, líquido; a definição DSR = DSR_HE − DSR_FALTA, VT e INSS = valor bruto da verba: o delta é com-menos-sem? sinal? (falta de 2 dias: DSR/VT não positivos); diferença legível. Deltas minúsculos permitem inferir salário? (aceitável: avalie e diga).
5. Competências: cruzar meses, FECHADA só aviso, sem mestre 422 / caso misto, sem consolidação, limite 12; dias úteis vs corridos na FALTA; hipotética aplicada à competência certa; erro nunca 500.
6. Testes: asserções fracas, mutantes que sobreviveriam, e2e de FERIAS/LICENCA ausentes, cobertura do 403/404 sem FOLHA; Clean Code/SOLID; regra pura em regras/.
Formato: lista ALTA/MÉDIA/BAIXA com arquivo:linha, problema, correção 1 linha; "Sem problemas em:" e "NÃO verificado:".
