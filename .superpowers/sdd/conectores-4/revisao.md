# Revisão do item 4 (teto mensal de HE + pendência FOLHA_TETO_HE), sonnet, medium. SOMENTE LEITURA, NÃO rode testes (o agente principal está rodando o e2e).

Worktree /home/caminhao/coding/praxis-wt-conectores, branch feat/folha-teto-he. Veja git status/diff (não commitado) e o contrato .superpowers/sdd/conectores-4/contrato.md. Não edite código, não commite. Responda curto, português, caveman.

Verifique com arquivo:linha:
1. consolidacao-ponto.ts / entrada.ts: excedenteDoTeto (teto null = 0; teto 0 válido; > vs >=), minutosHeAcimaDoTeto entra em CAMPOS_MINUTOS/snapshotZerado/snapshotValido/aplicarCorrecao sem invalidar snapshot antigo (ausente = 0)? Total de HE pago (50%/100%) realmente intacto?
2. PONTO DE DECISÃO: PATCH /folha/consolidacoes/:id (aplicarCorrecao) NÃO recalcula minutosHeAcimaDoTeto: corrigir HE à mão não tira nem cria a pendência; só refazer o consolidado recalcula. Isso é aceitável/limitação documentável ou bug? Proponha a menor correção se for bug (sem aplicar).
3. fonte-teto-he.ts: filtro JSON (path+gt) ok; chave estável; RLS/escritorioId; FOLHA desligada; LIMITE e truncado; prazo (fim da competência + 5 dias, nunca passado) e fuso; título sem dado sensível; competência FECHADA excluída. Registro em lembretes.module.ts e tipos.ts (tipo de origem, CHECK da migration, lista de origens em qualquer outro lugar: grep FOLHA_MESTRE_INCOMPLETO para achar todos os pontos que listam origens e confirme que FOLHA_TETO_HE está em todos).
4. Migrations 20261220120000_mestre_teto_he e 20261220121000_pendencia_teto_he: aditivas, GRANT UPDATE coluna (padrão do repo: confira outras colunas do MestreFolha), CHECK refeito sem perder origens existentes (compare com a migration anterior do CHECK), reversível/idempotente? RLS não afetada.
5. mestres.service/mestre-dto: validação do campo (inteiro >= 0, null aceito, limite máximo coerente com limiteHeMensalMinutos?), auditoria da alteração, dado não sensível; teto menor que o limite de 50%: comportamento definido?
6. Testes: asserções fracas, mutantes que sobreviveriam, e2e folha-teto-he cobre o que diz.
7. Clean Code/Architecture/SOLID.

Formato: lista numerada ALTA/MÉDIA/BAIXA, arquivo:linha, problema, correção em 1 linha. Termine com "Sem problemas em:" e "NÃO verificado:". Escreva também o resultado em /home/caminhao/coding/praxis-wt-conectores/.superpowers/sdd/conectores-4/revisao.md.out.md.
