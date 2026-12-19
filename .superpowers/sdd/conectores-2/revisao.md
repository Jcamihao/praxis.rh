# Revisão do item 2 (ajuste tardio de batida em competência fechada), sonnet, medium. SOMENTE LEITURA, NÃO rode testes.

Worktree /home/caminhao/coding/praxis-wt-conectores, branch feat/folha-ajuste-tardio. Veja git status/diff (não commitado), contrato .superpowers/sdd/conectores-2/contrato.md e relatorio.md. Não edite código. Responda curto, português, caveman, e escreva também em /home/caminhao/coding/praxis-wt-conectores/.superpowers/sdd/conectores-2/revisao.md.out.md.

Verifique com arquivo:linha:
1. MUDANÇA DE CONTRATO DA API: DELETE de marcação passava de 204 para 200 com { tardia }. Quem chama (frontend: grep em frontend/src por o serviço do ponto/marcações; testes e2e; outros módulos) quebra com 200+corpo? Para 204 o HttpClient devolve null; com 200 devolve objeto: provável compatível, mas confirme. Isso deveria ser 200 em mês aberto também? Coerência.
2. DELETE em mês fechado apaga a linha: o consolidado seguinte NUNCA vê a exclusão (ajustesTardios conta linhas com tardiaDaCompetencia; linha apagada some). Isso deixa a folha paga sem aviso de estorno quando o ajuste é uma exclusão. Confirme e diga a menor correção (ex.: tabela/linha de registro do ajuste ou contagem via auditoria) SEM aplicar.
3. Regra do período: ajustesTardios usa atualizadoEm dentro do período consolidado: atualizadoEm é @updatedAt automático? Qualquer outro update da linha (ex.: ajuste por outra razão, migration backfill) o muda e infla o contador? Fuso do período (atualizadoEm é timestamp UTC vs dia civil America/Sao_Paulo): ajuste às 22:30 do último dia cai no mês certo? Marcação tardia antiga re-ajustada num mês seguinte conta de novo (dias distintos)?
4. competenciaFechadaDoDia: limites, formato AAAA-MM com zero à esquerda, várias fechadas; consulta de competências FECHADAS filtrada por escritório/empresa do vínculo, RLS, sem N+1; cache? PUT em lote?
5. Migration: aditiva, GRANT UPDATE por coluna segue padrão, índice necessário para a contagem por período? Valores antigos null. Snapshot antigo sem ajustesTardios segue válido; PATCH não edita o campo.
6. Não bloqueia e não reabre: provas no e2e (contagem de linhas de folha antes/depois, estado continua FECHADA) são reais ou fracas? Mutantes que sobreviveriam.
7. Clean Code/Architecture/SOLID; lógica de contagem em competencias.service.ts em vez de regras puras.

Formato: lista numerada ALTA/MÉDIA/BAIXA, arquivo:linha, problema, correção 1 linha. Termine com "Sem problemas em:" e "NÃO verificado:".
