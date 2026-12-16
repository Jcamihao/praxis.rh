# Revisão do item 3 (drill-down do holerite, FolhaVerba.origens). Sonnet, medium. SOMENTE LEITURA, NÃO rode testes.

Worktree /home/caminhao/coding/praxis-wt-conectores, branch feat/folha-verba-origens (a partir da develop). Veja git status/diff (não commitado), contrato.md e relatorio.md em .superpowers/sdd/conectores-3/. Responda curto, português, caveman; escreva também em /home/caminhao/coding/praxis-wt-conectores/.superpowers/sdd/conectores-3/revisao.md.out.md. Dado da folha: foco em segurança e em não quebrar o cálculo.

Verifique com arquivo:linha:
1. ISOLAMENTO: toda origem carrega o vinculoId DA LINHA; AUSENCIA id só das ausências do próprio vínculo (carregarAusencias: filtro por vínculo e escritório?); nenhum dado de saúde (espécie/CID/categoria de licença) nas origens; holerite com as mesmas rotas/papéis de hoje (acesso não ampliou); RLS.
2. Cálculo financeiro intacto: calculo.service.ts grava origens SEM alterar valor/base/tratamento; erro ao montar origens grava null e loga, nunca derruba o cálculo (try/catch? ou só no origensDaVerba?); quando origens é calculado: dentro da transação do cálculo? custo de carregarAusencias por linha (N+1)? 
3. diasComHe: máx 31, ordenado, dentro do período; consolidacao-ponto.ts preenche só com dias com extras > 0 (definição certa em dia de folga/feriado, banco, aviso?); entrada.ts validação (snapshotValido com snapshot antigo sem o campo = [] válido; PATCH não edita); HE50/HE100/DSR_HE usam os mesmos dias (limitação aceitável? DSR_HE por dia de HE faz sentido?).
4. Migration: origens JSONB NULL aditiva; sem GRANT novo basta? (FolhaVerba é gravada pelo cálculo com INSERT: confira grants atuais; leitura do holerite lê a coluna nova); NULL no holerite = [].
5. holerite-mapa.ts: forma da resposta, verbas antigas (origens NULL) => []; limite 100 origens por verba; ordem estável; contrato do holerite no front existente: campo aditivo não quebra o front/testes existentes? Os e2e vizinhos (folha-holerite, folha-calculo) NÃO rodaram: diga quais asserções de holerite poderiam quebrar (toEqual estrito do corpo do holerite).
6. Testes: asserções fracas, mutantes que sobreviveriam, origem AUSENCIA de férias só em unit (e2e?), Clean Code/SOLID, regra pura sem I/O.
Formato: lista ALTA/MÉDIA/BAIXA com arquivo:linha, problema, correção 1 linha; "Sem problemas em:" e "NÃO verificado:".
