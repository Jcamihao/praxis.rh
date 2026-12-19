# Perguntas para o advogado trabalhista

Data de referência: 2026-12-19. Estado de todas as perguntas: **aberto**. Registro de resposta: ver README.md.

Para cada pergunta: contexto, comportamento atual do sistema (arquivo:linha), exemplo, pergunta objetiva, opção padrão e o que muda no produto. A opção padrão é o que o sistema faz hoje se não houver resposta. Não é recomendação jurídica.

Privacidade (LGPD) não é repetida aqui: ver docs/legal/README.md (12 perguntas).

---

## (a) Tipo de ausência no dossiê de desligamento e tipo do ASO

**Contexto.** O dossiê de desligamento é um CSV de referência. Por regra de design, ele leva ids, datas, tipos e status, e nunca conteúdo.

**Comportamento atual.**
- backend/src/dp/regras/dossie.ts:3-5: nada de conteúdo (espécie de afastamento, resultado de ASO, observação e dinheiro ficam fora).
- backend/src/dp/regras/dossie.ts:26: ASO entra com "tipo" (texto livre) e "realizadaEm".
- backend/src/dp/regras/dossie.ts:28: ausências entram com "tipo" (texto livre) e "situacao".
- backend/src/dp/regras/dossie.ts:75-81: linha de ASO sai com o tipo e "correcao de <id>".
- backend/src/dp/regras/dossie.ts:99: linha de ausência sai com o tipo e "fim <data> (<situação>)".
- Os tipos de ausência citados no código são FERIAS, LICENCA, ATESTADO, FALTA, OUTRO (backend/src/ponto/regras/excecao.ts:29-30, em comentário). ATESTADO não existe como enum no schema (backend/prisma/schema.prisma: nenhum resultado).

**Exemplo.** Empregado com atestado de 3 dias em março/2027, desligado em abril. O dossiê teria uma linha AUSENCIAS com titulo "ATESTADO", data "2027-03-10" e detalhe "fim 2027-03-12 (APROVADA)".

**Pergunta.** O tipo da ausência (por exemplo ATESTADO) e o tipo do ASO (por exemplo ADMISSIONAL, PERIODICO, DEMISSIONAL) podem constar no dossiê de desligamento, que fica com a empresa e o DP? Sim ou não, com a justificativa e o fundamento que você cita.

**Opção padrão.** Sim para tipo e data; não para resultado de ASO, espécie de afastamento, observação e CID. É o que o código faz hoje.

**Muda no produto.** Se não: retirar o tipo de ausência e de ASO do dossiê (dossie.ts:26, 28, 78, 99) e trocar por código genérico "AUSENCIA" e "ASO". Se sim, nada muda.

---

## (b) Descontos de uniforme e plano de saúde em folha (CLT art. 462) e autorização do colaborador

**Contexto.** A ideia é permitir desconto de uniforme e plano de saúde no holerite, por competência. O gestor propõe, o DP aprova. O plano prevê que o desconto seja informativo e entre no cálculo.

**Comportamento atual.** Implementado no branch `feat/folha-descontos` (ainda não integrado à develop): tabela `DescontoFolha` (migration 20261228100000), tipos UNIFORME, PLANO_SAUDE e OUTROS; só APROVADO entra no cálculo como verba SEM_INCIDENCIA (backend/src/folha/regras/descontos.ts). Teto de 30% do bruto por competência em `LIMITE_DESCONTOS_BPS = 3000`: o excedente não é aplicado e sai como aviso. O teto é hipótese a validar; a regra fica nesse único lugar. Autorização: data civil e referência do documento assinado (sem arquivo).

**Desenho proposto (ainda não implementado).**
- Fonte: docs/planos/plano-2026-12-15-usuarios-perfis-pix-descontos.md:11 e docs/planos/folha.md:14.
- Tipos fixos: uniforme, plano de saúde, e "outros" com descrição obrigatória.
- Informativo e entra no cálculo (reduz o líquido).
- Gestor propõe, DP aprova.
- Vai para a exportação.
- O plano diz "validar com advogado (CLT art. 462) e exigir autorização do colaborador".

**Exemplo.** Colaborador com salário de R$ 3.000,00. Desconto de uniforme de R$ 120,00 em março. Líquido cai de R$ X para R$ X − 120,00. Se for plano de saúde, o valor é o da mensalidade do colaborador.

**Perguntas.**
1. Desconto de uniforme e de plano de saúde pode ser feito no salário, com base no art. 462 da CLT? Sim ou não, com a justificativa.
2. Qual a forma de autorização do colaborador (escrita, por assinatura eletrônica simples, ou por aceite em tela) e até quando ela vale?
3. Em qual caso o desconto de uniforme é vedado (por exemplo, se o uniforme for de uso obrigatório e fornecido pelo empregador)?

**Opção padrão.** Nenhum desconto. O campo não existe. Só entra no produto após resposta sim às perguntas 1 e 2.

**Muda no produto.** Se sim: criar o tipo de desconto por competência com autorização registrada, aprovação do DP e teste. Se não: manter fora do produto e tirar da lista de funcionalidades do plano.

---

## (c) Ponto batido pelo colaborador (Portaria MTP 671/2021): REP-P, REP-A e atestado do art. 89

**Contexto.** A planilha de pessoas e ponto tinha "ponto batido pelo próprio colaborador (Portal do Colaborador): aberto, depende da Portaria 671/2021". A pesquisa de 2026-12-16 aponta que a portaria foi alterada pela Portaria MTP 1.486/2022, e que existem duas numerações circulando.

**Comportamento atual.**
- Não existe batida de ponto pelo colaborador no código (o registro é feito pelo DP/gestor).
- O estado jurídico e a numeração estão em docs/pesquisas/2026-12-16-portaria-671-2021-ponto-colaborador.md:9-23.
- Ponto com registro por exceção: ver (d).

**Exemplo.** Colaborador bate o ponto pelo celular às 08:00 e 17:00. Hoje o sistema não aceita essa marcação. Se aceitar, precisa de comprovante (REP-P/REP-A) e de regra de atestado.

**Perguntas.**
1. Para empresa com até 20 empregados, a batida feita pelo próprio colaborador exige REP-P ou REP-A (ou outro registrador)? Sim ou não, com o artigo do compilado vigente.
2. O atestado do art. 89 é obrigatório para justificar marcação feita fora do equipamento? Sim ou não.
3. O sistema pode ficar sem batida pelo colaborador nesta versão, com o registro feito pelo DP, e informar isso no contrato? Sim ou não.

**Opção padrão.** Sem batida pelo colaborador. O DP ou gestor registra. Não há REP.

**Muda no produto.** Se 3 = sim: nada muda, só texto de contrato. Se 1 = sim com exigência de equipamento: a funcionalidade fica fora desta versão. Se alguma batida for aceita no futuro: nova rodada de validação.

---

## (d) Registro de ponto por exceção (caminho C): adequação

**Contexto.** Empresa com até 20 empregados ativos pode registrar só as ocorrências (faltas, férias, licenças, afastamentos). O dia útil sem ocorrência vale como trabalho presumido, com declaração. Acima de 20, o regime não existe e o sistema não aplica a presunção.

**Comportamento atual.**
- backend/src/ponto/regras/excecao.ts:5-9: descrição do regime e referência ao caminho C.
- backend/src/ponto/regras/excecao.ts:11-15: limite de 20 empregados, e a dúvida de origem registrada no comentário (diz "Lei 14.420/2022", antes era 10). NAO verificado.
- backend/src/ponto/ponto-leitura.ts:266: só ativa o regime quando o número de vínculos ativos é até 20.
- backend/src/ponto/regras/banco.ts:62-83: dia útil sem marcação não vira pendência quando o regime está vigente.
- backend/src/ponto/regras/excecao.ts:19-27 (DIA_EXCECAO): PRESUMIDO, SEM_REGISTRO, MARCADO_INCOMPLETO.
- backend/src/ponto/excecao.service.ts:24: uso do limite.
- Declaração de adesão: backend/src/ponto/excecao.service.ts (NAO lido em detalhe nesta rodada).

**Exemplo.** Empresa com 18 empregados. Ativa o regime em 01/03/2027. Colaborador sem marcação numa terça-feira útil: o dia vira PRESUMIDO (trabalho presumido). Se a empresa tiver 21 empregados, o regime não ativa: o dia vira SEM_REGISTRO e entra na lista de pendências.

**Perguntas.**
1. O regime de exceção, com presunção de jornada para empresa de até 20 empregados, está adequado ao texto vigente? Sim ou não, com o artigo que você cita.
2. Basta a declaração da empresa para o regime valer, ou precisa de algo mais (por exemplo, acordo coletivo ou registro)?
3. O limite de 20 empregados conta vínculos ativos, ou empregados no estabelecimento, ou o grupo econômico? Qual?
4. Se a empresa passar de 20 no meio do mês, o regime cai no mesmo dia?

**Opção padrão.** Conta vínculos ativos na data. Regime ativo com até 20. A queda é automática quando passa de 20 (o sistema não presume).

**Muda no produto.** Se 1 = não: desligar o regime e voltar a pendência em toda ausência de marcação. Se 2 ou 3 mudarem: ajustar a contagem em ponto-leitura.ts:266 e a declaração. Se 4 = sim: nenhum código muda.

---

## (e) Saldo do Ponto refletir o aviso prévio (redução de jornada)

**Contexto.** No aviso trabalhado, o empregado pode reduzir 2 horas por dia ou sair 7 dias corridos antes. A redução mexe na jornada exigida. O saldo do Ponto precisa refletir isso, senão o banco aparece com saldo negativo injusto.

**Comportamento atual.**
- A redução existe na folha: backend/src/folha/regras/aviso-trabalhado.ts:3, 32-35 (2 h por dia; 7 dias corridos abonados).
- A folha aplica a redução na jornada exigida: backend/src/folha/regras/consolidacao-ponto.ts:219-226.
- O saldo do Ponto aceita ajuste de jornada por parâmetro: backend/src/ponto/regras/banco.ts:10, 40, 56. Nenhum código em backend/src/ponto alimenta esse parâmetro com o aviso (busca por avisoPrevio em backend/src/ponto: nenhum resultado).
- O aviso indenizado não mexe no saldo (aviso-trabalhado.ts:22).

**Exemplo.** Jornada de 480 min/dia. Aviso trabalhado de 30 dias, redução de 2 h por dia (120 min). Jornada exigida passa a 360 min. Trabalhou 360 min: saldo zero. Sem o ajuste no Ponto, o saldo vai a −120 min por dia útil.

**Pergunta.** No aviso trabalhado com redução de 2 h por dia, a jornada exigida do banco de horas do Ponto deve cair na mesma proporção? Sim ou não, com a justificativa. E no caso dos 7 dias corridos, o saldo deve ficar em zero nesses dias?

**Opção padrão.** Aplicar a redução só na folha. O saldo do Ponto não muda (estado atual, por falta de ligação).

**Muda no produto.** Se sim: ligar o aviso ao parâmetro ajusteDoDia (banco.ts:40) e testar com o exemplo acima. Se não: manter e documentar que o saldo do Ponto não considera o aviso.

---

## (f) Chave PIX apenas informativa em dados bancários

**Contexto.** O plano prevê tipo de chave PIX (CPF, CNPJ, e-mail, celular, aleatória) e a chave em dados bancários, cifrada e mascarada, exigindo conta ou PIX.

**Comportamento atual.** Não existe no código. Não há campo de PIX em backend/src nem em backend/prisma/schema.prisma. A única menção está em frontend/src/app/funcionalidades/inicio/dominio/linha-do-tempo.ts. Fonte do plano: docs/planos/plano-2026-12-15-usuarios-perfis-pix-descontos.md:10.

**Exemplo.** Colaborador com chave PIX CPF 000.000.000-00. O sistema guardaria a chave cifrada e mostraria só "***.***.***-00".

**Pergunta.** A chave PIX pode ser guardada como informação de pagamento (sem o sistema pagar) e exibida mascarada? Sim ou não, com a justificativa. Precisa de consentimento específico do colaborador?

**Opção padrão.** Não guardar chave PIX. O campo não existe.

**Muda no produto.** Se sim: criar o campo informativo, cifrado e mascarado, com teste de vazamento. Se não: retirar a chave PIX do plano e dos dados bancários. Pagamento continua fora do sistema.

---

## (g) Ex-colaborador: leitura do histórico por 90 dias

**Contexto.** O plano prevê que o histórico de um ex-colaborador fique legível por 90 dias após o desligamento, e depois some da tela.

**Comportamento atual.** O prazo de 90 dias não foi encontrado no código. O histórico é lido pelo vínculo (backend/src/pessoas/vinculo-historico.service.ts:18) e tem teto de 500 eventos (backend/src/pessoas/vinculos-leitura.service.ts:38-39). Não há corte por data após o desligamento.

**Exemplo.** Colaborador desligado em 01/10/2027. Em 15/01/2028 (dia 106), a tela ainda mostra o histórico, porque o código não corta por data.

**Pergunta.** Por quanto tempo o histórico de um ex-colaborador pode ficar legível para o RH da empresa? Sim ou não para 90 dias, ou outro prazo, com a justificativa e o fundamento. Esse prazo depende do prazo de guarda de documento trabalhista (ver docs/legal/retencao-e-eliminacao.md)?

**Opção padrão.** Sem corte: o histórico fica legível enquanto o vínculo existir (estado atual).

**Muda no produto.** Se houver prazo: criar corte por data após o desligamento, com teste. Se não: nada muda, e o texto de retenção fica como está.

---

## (h) Desligamento assistido: prazo de pagamento e orientações por motivo

**Contexto.** O desligamento assistido mostra ao DP o que fazer por motivo (FGTS, seguro-desemprego, aviso). O prazo de pagamento das verbas é contado a partir do fato.

**Comportamento atual.**
- Prazo de pagamento: 10 dias corridos a partir do fato (backend/src/dp/regras/conferencia.ts:25 e backend/src/dp/regras/desligamento.ts:25-29). O comentário cita CLT art. 477, par. 6º. NAO verificado.
- Orientações fixas por motivo, em backend/src/dp/regras/desligamento.ts:141-167 (FGTS) e 185-200 (seguro-desemprego). Exemplos: SEM_JUSTA_CAUSA: "saque integral do FGTS + multa de 40%"; RESCISAO_ACORDO: "saque de até 20% do saldo + multa de 20% (art. 484-A)"; APOSENTADORIA: "multa de 40% conforme decisão judicial".
- Seguro-desemprego: devido em SEM_JUSTA_CAUSA, RESCISAO_INDIRETA e CONTRATO_ENCERRADO (desligamento.ts:169-173).
- Aviso: a contagem usa a tabela AvisoPrevio (desligamento.ts:175-177).
- Data do S-2299: sétimo dia útil do mês seguinte (desligamento.ts:40-57). Não é pergunta deste documento, mas você pode confirmar.

**Exemplo.** Fato em 05/03/2027, motivo SEM_JUSTA_CAUSA. Prazo de pagamento: 15/03/2027 (10 dias corridos). Orientação: saque integral do FGTS e multa de 40%.

**Perguntas.**
1. O prazo de 10 dias corridos a partir do fato está correto para todas as verbas? Sim ou não, com o artigo.
2. Revise cada orientação de FGTS e seguro-desemprego por motivo (desligamento.ts:141-200). Qual está errada ou incompleta? Responda por linha.
3. A orientação de RESCISAO_ACORDO (saque de até 20% e multa de 20%) está correta? Sim ou não.
4. A orientação de APOSENTADORIA ("multa de 40% conforme decisão judicial") está correta? Sim ou não.

**Opção padrão.** Texto atual, com a nota de que o programa (seguro-desemprego e saque) segue a regra vigente (desligamento.ts:139-140).

**Muda no produto.** Corrigir o texto linha a linha. Prazo: se 1 = não, ajustar PRAZO_PAGAMENTO_RESCISAO_DIAS (conferencia.ts:25) e os testes.

---

## (i) Justa causa e aviso prévio (campos em PATCH /vinculos/:id) e estabilidades

**Contexto.** Ao desligar com justa causa pelo PATCH do vínculo, o sistema grava o motivo e o aviso. Também trata estabilidade (maternidade) como exceção, sem mostrar o motivo.

**Comportamento atual.**
- Recibo do PATCH com exceção de estabilidade: backend/src/pessoas/vinculo-dto.ts:52-60 (ExcecaoReciboDto e avisoPrevio). A exceção só aparece no recibo de justa causa, sem o motivo.
- Janela de estabilidade de maternidade: backend/src/pessoas/estabilidade-maternidade.ts:4-8. Janela: início da licença até fim + 5 meses. MOTIVO_JUSTA_CAUSA_MIN = 10 (constante sem explicação no código).
- Aviso prévio: backend/src/pessoas/aviso-previo-regras.ts:34-35 (30 dias + 3 por ano completo de casa, máximo 90) e 44-45 (redução só no aviso trabalhado).
- Cálculo de aviso indenizado: backend/src/folha/regras/rescisao.ts:73 (máximo 90) e 141.

**Exemplo.** Admissão 01/01/2020, desligamento 01/06/2027: anos completos 7, aviso indenizado = 30 + 21 = 51 dias. Empregada com licença-maternidade iniciada em 01/02/2027 (fim 30/06/2027): janela de estabilidade até 30/11/2027. Justa causa dada em 01/07/2027: o sistema avisa a exceção.

**Perguntas.**
1. A estabilidade de maternidade bloqueia desligamento sem justa causa até o fim da janela de 5 meses? Sim ou não, com o artigo.
2. Em caso de justa causa dentro da janela, o desligamento é válido? Sim ou não.
3. A fórmula do aviso (30 + 3 por ano, máximo 90) está correta? Sim ou não.
4. Outras estabilidades (CIPA, acidente de trabalho, pré-aposentadoria, dirigente sindical) devem entrar no sistema? Quais.

**Opção padrão.** Só maternidade, com a janela atual. Sem outras estabilidades.

**Muda no produto.** Se 1 ou 2 = não: ajustar a janela e o bloqueio. Se 4 = sim: nova exceção por tipo, com teste. Se 3 = não: ajustar aviso-previo-regras.ts:34-35 e rescisao.ts:73.

---

## (j) Assinatura eletrônica simples do ASO e do PGR (Lei 14.063/2020)

**Contexto.** O ASO e o PGR são assinados pelo usuário autenticado. O sistema guarda um selo (hash do conteúdo, sem o conteúdo) e a mensagem do selo.

**Comportamento atual.**
- Assinatura simples, art. 4º, I da Lei 14.063/2020 (comentário): backend/src/dp/regras/assinatura.ts:3-5.
- Tipos assináveis: ASO e PGR (assinatura.ts:5).
- Conteúdo canônico com id do alvo e campos ordenados: assinatura.ts:15-24. Hash SHA-256: assinatura.ts:26-28.

**Exemplo.** ASO do colaborador X, resultado "APTO". Usuário ADMIN assina. O sistema grava o hash do conteúdo com o id do ASO. Se o resultado mudar depois, o hash não bate.

**Perguntas.**
1. Para ASO e PGR, a assinatura eletrônica simples basta, ou o documento precisa de assinatura avançada ou certificado ICP-Brasil? Sim ou não.
2. A assinatura feita pelo usuário autenticado (sem certificado) vale como assinatura do médico ou do responsável técnico? Sim ou não.
3. Quem deve assinar o PGR (responsável técnico, representante legal, ou ambos)?

**Opção padrão.** Assinatura simples, pelo usuário logado. Não substitui a assinatura do médico ou do responsável técnico.

**Muda no produto.** Se 1 ou 2 = não: o ASO e o PGR ficam sem selo de assinatura até a assinatura avançada, e o botão "Assinar de novo" continua só para ADMIN (memória do DP). Se 3 = sim: ajustar quem pode assinar.

---

## (k) Textos de LGPD

Não repetido aqui. Ver docs/legal/README.md, seção "Perguntas objetivas para o advogado" (12 perguntas). Responda por lá.

---

## (l) Cláusulas do contrato de piloto e do DPA

**Contexto.** Antes do piloto com empresas, o contrato e o DPA precisam de revisão.

**Comportamento atual.**
- DPA (modelo com campos a preencher): docs/legal/dpa-contrato-de-tratamento-de-dados.md.
- Termos de uso com decisões pendentes: docs/legal/termos-de-uso.md.
- Pasta docs/piloto: não existe no repositório até esta data.
- Plano do piloto (60 dias, preço, DPA): docs/superpowers/plans/2026-12-19-prontidao-comercial.md, Frente 6.

**Perguntas.**
1. Os termos de uso e o DPA atendem um contrato de piloto B2B de 60 dias? Sim ou não, com as cláusulas que mudariam.
2. Cláusula de limitação de responsabilidade e foro: qual texto? (também está em docs/legal/README.md, pergunta 8).

**Opção padrão.** Usar os modelos de docs/legal, sem preenchimento pelo DP.

**Muda no produto.** Texto de contrato apenas. Nenhum código.

---

## (m) Prazos de CAT e de afastamento (INSS) mostrados com selo

**Contexto.** O diálogo de CAT e o módulo de afastamentos calculam prazos (comunicação de acidente, fim de afastamento, somatório de dias). O selo diz "Prazos calculados por regras ainda em validação" (frontend/src/app/funcionalidades/dp/dominio/textos-dp.ts:3).

**Comportamento atual.**
- Prazos de afastamento como dado (TabelaPrazoAfastamento): códigos CONCESSAO_MAIOR_15, CONCESSAO_ATE_15, SOMATORIO_60, NOVA_DOENCA_NO_PRAZO, FIM_AFASTAMENTO (backend/src/dp/regras/prazos.ts:16-22).
- Cálculos de vencimento: DIA_16_DA_OCORRENCIA (evento + 15 dias), DIA_15_MES_SEGUINTE, PRIMEIRO_DIA_DO_EVENTO (prazos.ts:25-30 e 79-88).
- Janela padrão de nova doença: 60 dias (prazos.ts:56); somatório padrão: 60 dias (prazos.ts:57).
- Seleção do código: backend/src/dp/regras/prazos.ts:90-117.
- Prazo da CAT: backend/src/dp/regras/prazo-cat.ts (NAO lido em detalhe nesta rodada).

**Exemplo.** Afastamento em aberto, iniciado em 10/03/2027, com 20 dias acumulados. A seleção dá CONCESSAO_MAIOR_15 com evento em 10/03/2027 (prazos.ts:94-96). A data que sai depende do cálculo gravado na linha da tabela (linha não lida nesta rodada).

**Perguntas.**
1. Os códigos e as contagens de prazo de afastamento (maior que 15 dias, somatório de 60 dias, nova doença em 60 dias) estão corretos para o empregador? Sim ou não, por código.
2. Qual é o prazo de comunicação da CAT que vale para o empregador? O código (prazo-cat.ts) está de acordo?
3. O prazo de afastamento deve ser contado em dias corridos ou em dias úteis?

**Opção padrão.** Regras atuais (prazos.ts), com o selo.

**Muda no produto.** Se 1 ou 2 = não: ajustar a tabela TabelaPrazoAfastamento (nova linha) e prazo-cat.ts. Se 3 = úteis: mudar a contagem em prazos.ts:79-88.

---

## NAO verificado

- Nenhuma norma foi confirmada. Números de artigo citados no código (CLT 462, 477, 484-A, 74; Lei 14.063; Lei 12.506; Portaria 671) são o que o código diz.
- Não foi testado em produção.
- Preço, custo e disponibilidade do advogado: fora deste documento.
