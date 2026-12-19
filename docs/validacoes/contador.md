# Perguntas para o contador

Data de referência: 2026-12-19. Estado de todas as perguntas: **aberto**. Registro de resposta: ver README.md.

Para cada pergunta: contexto, comportamento atual do sistema (arquivo:linha), exemplo, pergunta objetiva, opção padrão e o que muda no produto. A opção padrão é o que o sistema faz hoje se não houver resposta. Não é recomendação contábil.

---

## (a) 5º dia útil como prazo da folha

**Contexto.** A folha da competência anterior fica atrasada depois do 5º dia útil do mês seguinte. Dia útil pula sábado, domingo e os dias não úteis do escritório.

**Comportamento atual.**
- Cálculo: backend/src/folha/regras/prazo-folha.ts:30-43 (quintoDiaUtil). Constante: prazo-folha.ts:3. O comentário cita CLT art. 459 §1º (NAO verificado pela equipe).
- Uso: backend/src/folha/resumo-folha.service.ts:65. A regra exata de qual mês entra no cálculo (mesDoPrazo) NAO foi lida linha a linha nesta rodada.
- Atrasada: prazo-folha.ts:46-52 (folha não FECHADA e hoje maior que o prazo).
- Dias não úteis: só os do escritório (lista passada ao cálculo). NAO verificado se feriados nacionais são carregados nessa lista.

**Exemplo.** Competência de novembro/2026. Dezembro/2026: dias 1 (ter), 2 (qua), 3 (qui), 4 (sex) são úteis; 5 e 6 são fim de semana; 7 (seg) é o quinto dia útil. Prazo: **07/12/2026**, sem dia não útil do escritório.

**Perguntas.**
1. O prazo da folha é o 5º dia útil do mês seguinte à competência? Sim ou não, com o fundamento.
2. Os feriados nacionais contam como não úteis para o prazo? Sim ou não.
3. Se o 5º dia útil cair em ponto facultativo ou em fechamento bancário, muda? Sim ou não.

**Opção padrão.** 5º dia útil, sábado e domingo fora, e os dias não úteis cadastrados pelo escritório.

**Muda no produto.** Se 2 = sim: a lista de feriados nacionais entra no cálculo. Se 3 = sim: nova regra em prazo-folha.ts. Se 1 = não: trocar a constante DIA_UTIL_PRAZO_FOLHA (prazo-folha.ts:3).

---

## (b) Datas de FGTS e DCTFWeb e demais obrigações no calendário

**Contexto.** O calendário de obrigações mostra vencimento, estado (a fazer, conferido, transmitido) e antecipação em fim de semana ou feriado. As datas são dado semeado, não código.

**Comportamento atual.**
- Tabela semeada (backend/prisma/migrations/20261219130000_tabela_obrigacoes/migration.sql):
  - linha 12: FGTS, "Recolhimento do FGTS", dia 20 do mês seguinte.
  - linha 13: DCTFWEB, "Entrega da DCTFWeb", dia 15 do mês seguinte.
  - linha 14: AVISO_FERIAS, "Aviso de férias ao empregado", 30 dias antes do gozo.
  - Comentário do arquivo (linhas 1-7): "Datas de produção só valem depois de conferidas com o contador."
- Antecipação: fim de semana ou dia não útil antecipa para o dia útil anterior (backend/src/folha/regras/obrigacoes.ts:3-4 e 33-39).
- Dias não úteis do escritório: função obrigacoesDoMesDoEscritorio em backend/src/folha/obrigacoes-tabela.ts (usa dp/dias-nao-uteis, NAO lido).
- Vigência: "de" 2026-01-01, "ate" vazio (sem fim). Sem linha vigente ou com duas linhas sobrepostas: lista vazia, com aviso no log (função obrigacoesVigentes, obrigacoes-tabela.ts).

**Exemplo.** FGTS de novembro/2026 vence em 20/12/2026 (domingo). Pela regra atual, antecipa para **18/12/2026** (sexta). DCTFWeb de novembro/2026 vence em **15/12/2026** (terça). Aviso de férias para gozo em 05/01/2027: aviso até **06/12/2026**.

**Perguntas.**
1. FGTS: dia 20 do mês seguinte está correto? Sim ou não. Se não, qual dia?
2. DCTFWeb: dia 15 do mês seguinte está correto? Sim ou não.
3. Quando o vencimento cai em fim de semana ou feriado, o correto é antecipar (como está) ou adiar para o dia útil seguinte? Qual?
4. Aviso de férias: 30 dias antes do gozo está correto para o empregado? Sim ou não.
5. Há outras obrigações mensais que o calendário deve mostrar (por exemplo, GPS, RAIS, eSocial, CAGED)? Quais, com dia e regra.

**Opção padrão.** Os três itens da tabela. Antecipação para o dia útil anterior.

**Muda no produto.** Se 1 ou 2 = não: nova linha de vigência na tabela OBRIGACOES (nova linha com "de" novo e "ate" da anterior fechado no dia anterior). Se 3 = adiar: mudar a regra em obrigacoes.ts:33-39. Se 5 = há itens: nova linha ou novo tipo de regra.

---

## (c) Aviso de férias (art. 135 CLT) e redução do aviso prévio (art. 488)

**Contexto.** O aviso de férias ao empregado vem com antecedência. A redução do aviso trabalhado (2 horas por dia ou 7 dias corridos) é o art. 488.

**Comportamento atual.**
- Aviso de férias: só como obrigação de calendário, 30 dias antes do gozo (migration 20261219130000, linha 14). Pendência gerada em backend/src/lembretes/pendencias/fontes/fonte-obrigacao-vencendo.ts:31. Não há bloqueio no cálculo de férias.
- Redução: backend/src/folha/regras/aviso-trabalhado.ts:3 e 32-35. 2 horas por dia (REDUCAO_DUAS_HORAS_MIN) ou 7 últimos dias corridos abonados.
- Jornada exigida: backend/src/folha/regras/consolidacao-ponto.ts:219-226 (jornada menos a redução do aviso).

**Exemplo.** Aviso trabalhado de 30 dias, jornada 480 min/dia, redução de 2 h por dia. Jornada exigida: 360 min. Se escolher os últimos 7 dias corridos abonados: 23 dias trabalhados, 7 abonados.

**Perguntas.**
1. Aviso de férias: 30 dias antes do gozo é o prazo correto? Sim ou não.
2. Art. 488: a redução de 2 horas por dia ou os 7 dias corridos são o cálculo correto? Sim ou não. O empregado pode escolher só uma?
3. Na redução de 2 horas, o desconto é das horas ou do dia? Qual a base do cálculo do valor?

**Opção padrão.** 30 dias para aviso de férias. Redução como está: 2 horas ou 7 dias.

**Muda no produto.** Se 1 = não: trocar DIAS_ANTES_DO_GOZO na tabela. Se 2 ou 3 = não: ajustar aviso-trabalhado.ts e consolidacao-ponto.ts:219-226.

---

## (d) Compensação do banco de horas: regra atual e fronteira de 6 meses

**Contexto.** O banco de horas acumula horas extras e folgas. A compensação e a fronteira de 6 meses (citada no plano) precisam de regra de negócio.

**Comportamento atual.**
- Saldo do vínculo (marcações completas, de admissão até hoje, mais ajustes): backend/src/ponto/regras/banco.ts:30-60.
- Dia útil sem marcação não entra no saldo (vira pendência): banco.ts:62-83.
- Ajustes de banco (entram e saem, sem editar): backend/src/ponto/banco-horas.service.ts:28-30 (limite de 200 ajustes).
- Flag por vínculo: usaBancoDeHoras (backend/src/folha/mestres.service.ts:70 e 321). Efeito na folha: backend/src/folha/competencias.service.ts:717 e 733 (saldos anteriores só para vínculos com a flag).
- Fronteira de 6 meses e regra de compensação: NAO encontrado no código (busca por "seis meses", "6 meses", "semestre" em backend/src/ponto e backend/src/folha: nenhum resultado).

**Exemplo.** Colaborador acumula +20 h em janeiro/2027. Pela regra atual, o saldo fica no banco sem prazo de vencimento. Sem regra de compensação, o sistema não paga nem concede folga.

**Perguntas.**
1. O banco de horas tem prazo de compensação? Qual? Sim ou não para 6 meses, com o fundamento.
2. O saldo não compensado no prazo deve ser pago em folha? Sim ou não, e com que acréscimo?
3. A flag deve valer por vínculo ou por convenção coletiva? Qual?

**Opção padrão.** Saldo sem vencimento. Sem pagamento automático. Só ajuste manual.

**Muda no produto.** Se 1 = sim: criar regra de vencimento em banco.ts e no fechamento da folha, com teste. Se 2 = sim: crédito de horas em folha (novo tipo de verba).

---

## (e) DSR sobre horas extras: fórmula

**Contexto.** O DSR (descanso semanal remunerado) sobre hora extra entra como provento. A fórmula atual é a mais comum, mas precisa de confirmação.

**Comportamento atual.** **Divergência:** o plano diz que a fórmula está pendente no contrato, mas o contrato diz que está implementada (docs/CONTRATO-FOLHA.md:135).
- Fórmula: DSR_HE = (HE50 + HE100 do mês) × dias de repouso ÷ dias úteis do mês, com uma só arredondagem (backend/src/folha/regras/dsr-he.ts:4-27).
- Dias de repouso = domingos e dias não úteis do escritório (docs/CONTRATO-FOLHA.md:112).
- Pendência ainda aberta no contrato: "pontes entram no DSR" (docs/CONTRATO-FOLHA.md:139).
- Tributa INSS, IRRF e FGTS (docs/CONTRATO-FOLHA.md:135).

**Exemplo.** HE50 + HE100 do mês = R$ 1.000,00. Dias úteis = 22. Repouso = 5 (domingos e feriados). DSR = 1.000,00 × 5 ÷ 22 = **R$ 227,27**.

**Perguntas.**
1. A fórmula (HE do mês × dias de repouso ÷ dias úteis) está correta? Sim ou não, com o fundamento. Se não, qual?
2. Pontes (dia útil entre feriado e fim de semana) entram como dia de repouso? Sim ou não.
3. Dias úteis do mês: contam sábado (se trabalhado) ou só dias da jornada? Qual?

**Opção padrão.** A fórmula do código, sem pontes, com dias úteis da jornada do colaborador.

**Muda no produto.** Se 1 = não: ajustar dsr-he.ts. Se 2 = sim: mudar a contagem de repouso (docs/CONTRATO-FOLHA.md:139 já lista como pendente). Se 3 = mudar a base dos dias úteis.

---

## (f) Formato de exportação para a contabilidade (Onvio e Domínio)

**Contexto.** O plano prevê exportação para o escritório contábil (Onvio ou Domínio). O código tem outro formato.

**Comportamento atual.**
- **Divergência:** não há formato Onvio nem Domínio no código (busca por "Onvio" e "Dominio" em backend/src: nenhum resultado).
- Exportação atual: JSON versão 1 (fonte completa) e CSV resumo (backend/src/folha/regras/exportacao-canonica.ts:3-4).
- Cabeçalho do CSV: empresa, competencia, vinculo, codigo, evento, valor, base (exportacao-canonica.ts:6-14).
- Cada verba entra numa categoria só, por prioridade INSS > IRRF > FGTS (exportacao-canonica.ts:49). Perde informação de verba que incide em mais de um tributo.
- Descontos entram na exportação (docs/planos/plano-2026-12-15-usuarios-perfis-pix-descontos.md:11).

**Exemplo.** Verba DSR_HE de R$ 227,27 incide em INSS, IRRF e FGTS. No CSV ela sai com uma categoria só (INSS, pela prioridade). As bases de IRRF e FGTS ficam fora do arquivo.

**Perguntas.**
1. Qual layout o escritório contábil recebe hoje: Onvio, Domínio, ou outro? Qual o nome exato do arquivo e das colunas?
2. Para cada verba, o contador precisa de uma linha por tributo (INSS, IRRF, FGTS) ou basta uma?
3. Quais eventos (proventos e descontos) são obrigatórios no arquivo?

**Opção padrão.** JSON e CSV atuais, sem Onvio nem Domínio.

**Muda no produto.** Se 1 = Onvio ou Domínio: novo gerador de layout, com teste de cada coluna. Se 2 = sim: uma linha por tributo no CSV (muda exportacao-canonica.ts:49).

---

## (g) Custo parcial no Início

**Contexto.** O Início mostra o custo da folha do escritório. O dono decidiu o custo parcial (docs/planos/folha.md:16), mas não definiu o que entra.

**Comportamento atual.** O custo só aparece para ADMIN e só com a folha ligada (backend/src/inicio/inicio.service.ts:71-74). ANALISTA não consulta as tabelas. Não há definição de quais componentes entram no custo parcial.

**Exemplo.** Empresa com salário bruto de R$ 30.000,00 no mês. Custo parcial = salário mais INSS patronal? Ou só o salário? O sistema hoje não calcula esse número: NAO verificado o que a função custoSeguro soma.

**Perguntas.**
1. O custo parcial mostrado no Início deve ser: salário bruto, salário mais encargos patronais, ou outro? Qual?
2. Quais encargos entram (INSS patronal, FGTS, RAT/terceiros, VT, benefícios)?
3. Os valores mostrados são de competência fechada, de competência em aberto, ou os dois?

**Opção padrão.** Salário bruto de competência fechada, só para ADMIN (estado atual, a confirmar o que custoSeguro soma).

**Muda no produto.** Se 1 ou 2 mudarem: revisar a soma em inicio.service.ts e o texto do Início. Não mostrar número sem a definição.

---

## (h) INSS, IRRF e FGTS: tabelas semeadas e vigências

**Contexto.** As tabelas de INSS e IRRF estão semeadas com vigência de 2026. Não há tabela de FGTS.

**Comportamento atual.**
- Vigências: todas com "de" 2026-01-01 e "ate" 2026-12-31 (backend/prisma/migrations/20261211010000_tabelas_legais/migration.sql, linhas 91-94: INSS, IRRF_MENSAL, MINIMO, SALARIO_FAMILIA).
- Fonte declarada no comentário do arquivo (linhas 4-18): Portaria Interministerial MPS/MF 13/2026 (INSS, mínimo, teto, salário-família); Lei 15.191/2025 e Lei 15.270/2025 (IRRF e redutor). NAO verificado pela equipe.
- INSS (linhas 98-101): teto 847.555 centavos (R$ 8.475,55); faixas 7,5%, 9% (ded. R$ 24,32), 12% (ded. R$ 111,40), 14% (ded. R$ 198,49).
- IRRF (linhas 105-109; ver linha 92): deduções por dependente R$ 189,59; desconto simplificado R$ 607,20; redutor zera até R$ 5.000,00.
- Mínimo: R$ 1.621,00 (linha 93). Salário-família: teto R$ 1.980,38, cota R$ 67,54 (linha 94).
- **Falta FGTS**: não há tabela de FGTS em TabelaLegal. Alíquota de 8% e multa de 40% estão como constantes no código (backend/src/folha/regras/rescisao.ts:75-76).
- **Falta 2027**: com "ate" em 2026-12-31, competência de 2027 sem tabela dá erro explícito "sem tabela para a competencia" (backend/src/folha/tabelas-folha.service.ts:15-20). Não há cálculo silencioso.

**Exemplo.** Salário de R$ 3.000,00 em 2026: INSS e IRRF saem da faixa vigente. Em jan/2027, sem linha nova, a folha trava.

**Perguntas.**
1. Os valores de INSS, IRRF, mínimo e salário-família (linhas 91-101 e 105-109) estão corretos para 2026? Sim ou não, por item.
2. Para o FGTS: a alíquota de depósito mensal (8%) e a multa (40%) estão corretas? Sim ou não. Há exceção (aprendiz, doméstico)?
3. Quando sair a tabela de 2027, você envia os valores? Qual a data prevista?

**Opção padrão.** Os valores da tabela. FGTS fixo em 8% e 40% no código. Competência sem tabela = erro (trava a folha).

**Muda no produto.** Se 1 = não: nova linha de vigência ou correção. Se 2 = não: FGTS vira tabela. Se 3 = sem data: avisar o DP que a folha de 2027 trava até a tabela.

---

## (i) 13º e rescisão: fórmulas atuais e três casos para conferir

**Contexto.** O 13º é calculado por avos (com salário vigente e média de variáveis). A rescisão tem saldo de salário, férias, 13º, aviso e multa informativa.

**Comportamento atual.**
- 13º: avos com 15 dias ou mais de vínculo (backend/src/folha/regras/decimo.ts; testes em backend/src/folha/regras/decimo.spec.ts:61-83). Média de variáveis (HE, adicionais, DSR_HE): decimo.spec.ts:95-127.
- Rescisão: backend/src/folha/regras/rescisao.ts. Aviso indenizado: rescisao.ts:141 (30 + 3 por ano, máximo 90).
- Multa informativa (fora do líquido): rescisao.ts:251-261 (40% x (saldo FGTS + 8% x base FGTS)). Comentário no código: "Fórmula a validar" (rescisao.ts:251).
- Base FGTS inclui saldo, 13º e aviso indenizado (backend/src/folha/regras/rescisao.spec.ts:111).
- Aviso indenizado incide FGTS (Súmula 305 TST, citada no código): backend/src/folha/regras/verbas.ts:35 ("a validar").
- Verba indenizatória fora da média do 13º: backend/src/folha/meses-folha.ts:10 ("a validar com contador").

**Três casos para conferir** (valores dos próprios testes):
- **Caso 1, 13º com 9 avos.** Salário R$ 3.000,00, 9 avos: 3.000,00 × 9 ÷ 12 = **R$ 2.250,00** (decimo.spec.ts:70).
- **Caso 2, aviso indenizado.** Salário R$ 3.000,00 ÷ 30 × 33 dias = **R$ 3.300,00** (rescisao.spec.ts:95).
- **Caso 3, multa informativa.** 40% × (saldo FGTS R$ 5.000,00 + 8% × base R$ 7.300,00) = **R$ 2.233,60**, fora do líquido (rescisao.spec.ts:115). A base de R$ 7.300,00 é 1.500,00 de saldo + 2.500,00 de 13º + 3.300,00 de aviso (rescisao.spec.ts:111).

**Perguntas.**
1. Caso 1: 2.250,00 está correto? Sim ou não.
2. Caso 2: o aviso indenizado de 33 dias (30 + 3 por ano) é esse valor? Sim ou não. O aviso indenizado entra na base do FGTS?
3. Caso 3: a multa de 40% sobre o saldo mais 8% da base (com 13º e aviso) está correta? Sim ou não.
4. Os avos de 13º contam mês com 15 dias ou mais? Sim ou não.

**Opção padrão.** Fórmulas atuais. Multa informativa, sem efeito no líquido.

**Muda no produto.** Se algum caso = não: corrigir a fórmula e o teste correspondente. Se 2 = não sobre base FGTS: ajustar rescisao.ts:111 (teste) e a nota da multa.

---

## (j) Vale-transporte, adiantamento e pensão

**Contexto.** Estas deduções entram no líquido. Cada uma tem regra própria.

**Comportamento atual.**
- VT: menor entre o custo do VT e 6% do salário-base, ambos proporcionais aos dias com benefício (backend/src/folha/regras/deducoes.ts:44 e 177-182).
- Adiantamento: lançado na competência e descontado no cálculo (backend/src/folha/adiantamentos.service.ts; ordem no contrato: docs/CONTRATO-FOLHA.md:89).
- Pensão: valor fixo, ou percentual sobre (base do INSS − INSS) (backend/src/folha/regras/deducoes.ts:208-226). Entra antes do IRRF, por decisão do dono em 2026-12-09 (docs/CONTRATO-FOLHA.md:89).
- Ordem das deduções: faltas, bases, INSS, pensão, IRRF, VT e benefício, adiantamento, salário-família (docs/CONTRATO-FOLHA.md:89).

**Exemplo.** Salário R$ 3.000,00, VT custo R$ 400,00 por mês, 22 dias úteis, 22 dias com benefício. 6% do salário = R$ 180,00. Desconto = menor entre R$ 400,00 e R$ 180,00 = **R$ 180,00**.

**Perguntas.**
1. O desconto de VT (menor entre custo e 6%) está correto? Sim ou não.
2. A pensão antes do IRRF (reduz a base do IRRF) está correta? Sim ou não.
3. O adiantamento descontado no mês segue essa ordem? Sim ou não.

**Opção padrão.** Regras atuais.

**Muda no produto.** Se 1 = não: ajustar deducoes.ts:177-182. Se 2 ou 3 = não: mudar a ordem em deducoes.ts.

---

## (k) Retenção de documentos fiscais e trabalhistas

**Contexto.** O sistema guarda folha, ponto, documentos de admissão e ASO. Os prazos de guarda alimentam o documento de retenção.

**Comportamento atual.**
- Prazos propostos em docs/legal/retencao-e-eliminacao.md (rascunho).
- A rotina de eliminação não está implementada (docs/legal/README.md, resumo de verificação).

**Perguntas.**
1. Quais documentos da folha (holerite, recibo, folha, livro de ponto) precisam de guarda, e por quanto tempo? Indique a lei citada.
2. Para o FGTS e a DCTFWeb, qual o prazo de guarda das guias e dos comprovantes?
3. Para ponto (quando aplicável) e para documentos de admissão e demissão, qual o prazo?

**Opção padrão.** Prazos propostos no documento de retenção, marcados como "a validar".

**Muda no produto.** Os prazos vão para o documento de retenção e, depois, para a rotina de eliminação (fora desta frente).

---

## NAO verificado

- Nenhuma norma, alíquota ou tabela foi confirmada. Os valores citados são os do código e dos testes.
- Não foi executada a folha em produção nem conferido o resultado contra cálculo externo.
- Pontes no DSR, custo parcial e prazo do banco de horas dependem de resposta.
