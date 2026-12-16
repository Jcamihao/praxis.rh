# Revisão 2 do item 2 (AjusteTardio). Sonnet, medium. SOMENTE LEITURA, NÃO rode testes.

Worktree /home/caminhao/coding/praxis-wt-conectores, branch feat/folha-ajuste-tardio. Veja git status/diff (não commitado), contrato.md, revisao.md.out.md (1a revisão), correcoes-1.md e relatorio.md em .superpowers/sdd/conectores-2/. Responda curto, português, caveman; escreva também em /home/caminhao/coding/praxis-wt-conectores/.superpowers/sdd/conectores-2/revisao-2.md.out.md.

Confirme com arquivo:linha se as 2 ALTAS da 1a revisão foram resolvidas de verdade e procure regressões:
1. Exclusão em mês fechado registra AjusteTardio EXCLUIU na MESMA transação (falha no insert desfaz a batida? o insert acontece antes do delete/depois? uso do tx correto, não do prisma global) e o consolidado seguinte a conta mesmo sem a linha.
2. Contagem não infla: dias distintos; período por criadoEm em dia civil America/Sao_Paulo (conversão correta, não UTC; fronteira 22:30 SP / 01:30 UTC do dia seguinte); ajuste antigo não conta de novo em mês posterior; competência afetada vs competência consolidada.
3. Migration nova (substituiu a anterior não mergeada: não resta rastro da coluna tardiaDaCompetencia em schema, DTOs, mapeamento, testes): RLS ENABLE + FORCE, política por escritorio, GRANT só SELECT/INSERT, CHECK do tipo, FKs, índice; confira contra uma tabela recente do repo; segurança/isolamento entre escritórios provado no ponto-rls?
4. Recibo de escrita: resposta do PUT/DELETE inclui tardia; tardia coerente com o registro gravado. DELETE 204→200 documentado.
5. Dado: AjusteTardio guarda só ids/datas/tipo, sem dado pessoal sensível. Auditoria dos eventos? (a tabela é o registro; basta?)
6. Testes: asserções fracas, independência de ordem, mutantes sobreviventes possíveis; Clean Code/SOLID (aplicarConvenios extraído mudou comportamento? regressão em competencias.service).
Formato: lista ALTA/MÉDIA/BAIXA com arquivo:linha, problema, correção 1 linha; "Sem problemas em:" e "NÃO verificado:".
