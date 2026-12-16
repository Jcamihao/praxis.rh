# Revisão do item 6 (Folha lê o Afastamento do DP), sonnet, medium. SOMENTE LEITURA.

Worktree /home/caminhao/coding/praxis-wt-develop, branch feat/folha-le-afastamento-dp. Não edite código nem commite. Escreva o resultado em /home/caminhao/coding/praxis-wt-develop/.superpowers/sdd/conectores-6/revisao.md.out.md e responda curto (português, caveman).

Escopo: git diff (não commitado) em backend/src/folha/competencias.service.ts, competencias.service.spec.ts e o arquivo novo backend/test/folha-afastamento-dp.e2e-spec.ts. Contrato: .superpowers/sdd/conectores-6/contrato.md. Mexe em dado de saúde cifrado e no cálculo da folha: segurança e correção financeira.

Verifique, com arquivo:linha:
1. DEDUPE com origem ATESTADO: Afastamento.ausenciaOrigemId pode apontar para uma Ausencia de QUALQUER tipo (dp/afastamentos.service.ts ~107). O código só descarta da lista a Ausencia tipo LICENCA (comFontes) e só pula a leitura da espécie para as de origem (fontesDeAfastamento). Se a origem for ATESTADO (o caso típico da origem ATESTADO_SOMA: "atestados somam mais de 15 dias, registre o afastamento"), os dias do atestado continuam como falta com atestado E o Afastamento cinde o mesmo período como LICENCA: há contagem dupla, dia pago duas vezes ou desconto errado? Rastreie consolidarPonto/registrarDia/cobertoPorAusencia e afastamentos.ts com um exemplo numérico e diga o resultado hoje. Se houver bug, proponha a correção mínima (1 linha) e o teste que o prova; NÃO aplique.
2. Janela: fim nulo, fim efetivo após prorrogação (prorrogar atualiza Afastamento.fim), afastamento que começa antes da janela, afastamento que termina em periodo.de - 1 (limite de DIAS_PRORROGACAO), fuso (diaCivil/diaParaData) em TZ diferentes.
3. Segurança: espécie decifrada com o AAD do DP (campos-afastamento.ts), nunca logada nem devolvida; auditoria LEU Afastamento só quando leu; escritorioId do ator em toda consulta; RLS (o e2e prova isolamento entre escritórios de verdade ou só no mock?); DP desligado = zero consultas a afastamento; erro de decifração não vaza texto cifrado.
4. Desempenho: uma consulta de afastamentos por chamada, sem N+1; limite de linhas.
5. Testes que não provam o que dizem (asserções fracas), mutantes que sobreviveriam, caminho sem PONTO versus com PONTO cobertos nos dois.
6. Clean Code/Architecture/SOLID: método lerAfastamentosDp e comFontes (responsabilidade única, duplicação com o ramo de Ausencia).

Formato: lista numerada com severidade (ALTA/MÉDIA/BAIXA), arquivo:linha, problema, correção em 1 linha. Termine com "Sem problemas em:" e "NÃO verificado:". Se rodar teste, 1 arquivo por vez com nice -n 19 ionice -c3 taskset -c 0,1.
