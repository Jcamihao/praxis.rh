# Revisão do item 5 (GET /ponto/:vinculoId/visao-folha), sonnet, medium. SOMENTE LEITURA, NÃO rode testes (o principal roda).

Worktree /home/caminhao/coding/praxis-wt-conectores, branch feat/folha-visao-ponto. Veja git status/diff (não commitado), contrato .superpowers/sdd/conectores-5/contrato.md e relatorio.md. Não edite código. Responda curto, português, caveman, e escreva também em /home/caminhao/coding/praxis-wt-conectores/.superpowers/sdd/conectores-5/revisao.md.out.md.

Verifique com arquivo:linha:
1. Segurança/RLS: rota só ADMIN/ANALISTA (como é garantido? guard/decorator igual aos outros GET?), sem token 401, escritorioId do ator em toda consulta, vínculo de outro escritório = 404 sem vazar existência; mutante "sem filtro de escritório" sobreviveu: confirme que RLS cobre e que o teste prova o 404 de outro escritório de verdade. Cache-Control no-store realmente enviado? Auditoria LEU registrada com o alvo certo e sem dado sensível no log? O snapshot devolvido contém dado de saúde (espécie de afastamento, CID)? Se sim, é exposto indevidamente?
2. Não grava: nenhuma escrita (inclui auditoria LEU, que é permitida), lerPeriodo agora público: efeito colateral, mudou comportamento de consolidar? Regressão em CompetenciasService.
3. Rota no controller da Folha com prefixo /ponto: conflito de rota com PontoController (@Get(':vinculoId') engole 'visao-folha'? ordem de registro dos módulos/controllers decide!). Prove lendo a ordem de registro ou aponte teste que prova (o e2e bate na rota real?). Risco de ciclo de módulos.
4. 404 sem FOLHA vs 403 do RequerModulo: coerente com o resto? Validação de ano/mes (limites), vínculo inexistente, competência fechada.
5. Testes fracos / mutantes que sobreviveriam; Clean Code/Architecture/SOLID.

Formato: lista numerada ALTA/MÉDIA/BAIXA, arquivo:linha, problema, correção 1 linha. Termine com "Sem problemas em:" e "NÃO verificado:".
