# Revisão 2 do item 1 (destino das horas). Sonnet, medium. SOMENTE LEITURA, NÃO rode testes (há outros agentes rodando).

Worktree /home/caminhao/coding/praxis-wt-conectores, branch feat/folha-destino-horas. Veja git status/diff (não commitado), contrato.md, revisao.md.out.md (1a revisão), correcoes-1.md e relatorio.md em .superpowers/sdd/conectores-1/. Responda curto, português, caveman; escreva também em /home/caminhao/coding/praxis-wt-conectores/.superpowers/sdd/conectores-1/revisao-2.md.out.md.

Decisão do dono: compensação usa o saldo ANTERIOR ao mês (até periodo.de - 1). Confirme com arquivo:linha:
1. REGRESSÃO: o consolidado do período (batidas, extras, faltas, bancoHorasMinutos e todo campo antigo) usa a leitura do período exatamente como na develop? git diff contra a develop (git diff develop...HEAD ou contra o commit base 1c5278b/9afe8f4) em competencias.service.ts e consolidacao-ponto.ts: alguma mudança de comportamento em quem NÃO usa banco? Specs existentes só com acréscimos?
2. Saldo anterior: saldoAnteriorDoPeriodo/saldoDoVinculo com hoje = periodo.de-1: o saldo exclui o período e ajustes (ajustesMin) com data posterior? Vínculo admitido no meio do mês/depois do período = 0? Desligado antes? Sinal (negativo = devido) coerente com destinoDasHoras; compensação nunca excede o saldo devido nem as HE; saldo positivo (crédito) compensa 0.
3. Leitura do histórico só com usaBancoDeHoras true e só para esses vínculos (não para a empresa toda): consulta única sem N+1? escritorioId do ator, RLS, decifração de espécie de afastamento (o historico traz ausências/afastamentos? dado de saúde: o histórico lê coisas que não precisa?). Custo cresce com o tempo: há limite?
4. destinoDasHoras: invariante, RangeError para inválidos (quem chama pode lançar 500 com snapshot corrompido? trate), teste de propriedade com cobertura de ramos assertada. snapshotValido com a relação compensadas+excedentes<=HE: snapshot antigo sem os campos continua válido?
5. Mestre: usaBancoDeHoras boolean estrito ("false" string=400, null=400), PUT sem campo mantém, auditoria, GRANT, folha-rls atualizado, migration aditiva.
6. Testes fracos/mutantes que sobreviveriam; Clean Code/SOLID.
Formato: lista ALTA/MÉDIA/BAIXA com arquivo:linha, problema, correção 1 linha; "Sem problemas em:" e "NÃO verificado:".
