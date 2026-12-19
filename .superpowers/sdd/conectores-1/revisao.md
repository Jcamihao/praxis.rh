# Revisão do item 1 (destino das horas). Sonnet, medium. SOMENTE LEITURA, NÃO rode testes.

Worktree /home/caminhao/coding/praxis-wt-conectores, branch feat/folha-destino-horas. Veja git status/diff (não commitado), contrato.md e relatorio.md em .superpowers/sdd/conectores-1/. Responda curto, português, caveman; escreva também em /home/caminhao/coding/praxis-wt-conectores/.superpowers/sdd/conectores-1/revisao.md.out.md.

Verifique com arquivo:linha:
1. SENTIDO DO SALDO do banco de horas: saldo negativo = horas devidas pelo funcionário? Confira como o Ponto calcula bancoHorasMinutos (grep) e se o haiku leu o sinal certo. Se estiver invertido, as HE seriam "compensadas" contra crédito, o que é erro financeiro. Exemplo numérico.
2. destinoDasHoras (destino-horas.ts): invariante compensadas+aPagar+excedentes===extras em todos os ramos (extras 0, teto 0, teto null, saldo 0, saldo > extras, saldo positivo, valores negativos/NaN de entrada); sem flag compensadas=0; sem arredondamento; teste de propriedade realmente gera casos?
3. Ligação em consolidacao-ponto.ts: minutosHe50/100 e total pago INTACTOS (prove lendo; regressão dos specs de calculo/motor sem alteração? git diff não deve tocar neles); horasExcedentesMinutos vs minutosHeAcimaDoTeto: relação e documentação; PONTO desligado = 0.
4. entrada.ts: campos novos fora de editáveis do PATCH, snapshot antigo válido (ausente=0), snapshotZerado, validação.
5. Mestre: usaBancoDeHoras no DTO (boolean estrito: "false" string? null=400), PUT sem campo mantém, auditoria, GRANT UPDATE por coluna e lista do folha-rls atualizada; migration aditiva; RLS intacta.
6. Testes: asserções fracas, mutantes que sobreviveriam, e2e prova de verdade o compensado>0 só com a flag.
7. Clean Code/Architecture/SOLID.
Formato: lista ALTA/MÉDIA/BAIXA com arquivo:linha, problema, correção 1 linha; "Sem problemas em:" e "NÃO verificado:".
