# Mutantes do Ponto e banco de horas (backend)

Revisao de seguranca do item PONTO. Cada mutante altera uma linha (codigo ou banco), roda as suites (unitarios de src/ponto, src/modulos e src/auditoria; e2e ponto e ponto-cenarios; serial ponto-rls) e restaura. Mutantes de banco (prefixo Q) rodam como ALTER/GRANT no Postgres e sao desfeitos logo apos. "Caiu" = teste que falhou.

Observacoes:
- A RLS esconde a falta de `escritorioId` nos where durante os testes de banco. Por isso os mutantes S1 a S15 so caem no teste novo `src/ponto/servicos.spec.ts`, que registra cada consulta e exige o escritorio no where ou no data (defesa em profundidade).
- B39 e B40 (hoje em UTC) caiam no e2e so quando a data UTC difere da de Sao Paulo (depois das 21h); agora caem sempre, em `servicos.spec.ts` (relogio fixo em sexta 22:00 de Sao Paulo).
- Equivalentes: nenhum identificado.

## Codigo

| # | Mutante | Resultado | Teste que caiu |
|---|---|---|---|
| B1 | ordem: igual aceito (<= vira <) | SOBREVIVEU, depois morto | novo: marcacao › ordem: entrada < saida do intervalo < retorno < saida, estritamente |
| B2 | ordem das batidas nunca recusada | morto | marcacao › ordem: entrada < saida do intervalo < retorno < saida, estritamente |
| B3 | intervalo incompleto aceito | morto | marcacao › intervalo com uma ponta so = 400 |
| B4 | dia futuro aceito | morto | marcacao do dia (PUT / DELETE) › erros do contrato: futuro, antes da admissao, ordem, intervalo incompleto, ob |
| B5a | dia antes da admissao aceito | morto | marcacao do dia (PUT / DELETE) › erros do contrato: futuro, antes da admissao, ordem, intervalo incompleto, ob |
| B5b | dia depois do desligamento aceito | SOBREVIVEU, depois morto | novo: desligamento e ausencias › dia depois do desligamento = 400; o proprio dia do desligamento = 200 |
| B6a | dia coberto por ausencia aceito | morto | marcacao do dia (PUT / DELETE) › ausencia de FERIAS cobrindo o dia: 409 e nada gravado |
| B6b | so FERIAS impede (atestado/licenca aceitos) | SOBREVIVEU, depois morto | novo: consultas em lote e teto › ausencia cancelada nunca conta: na leitura e na trava de marcacao |
| B6c | ausencia CANCELADA ainda impede marcacao | SOBREVIVEU, depois morto | novo: consultas em lote e teto › ausencia cancelada nunca conta: na leitura e na trava de marcacao |
| B7a | atraso com tolerancia de 5 | morto | marcacao › atraso so quando a entrada passa da prevista (sem tolerancia) |
| B7b | atraso com sinal trocado | morto | marcacao › atraso so quando a entrada passa da prevista (sem tolerancia) |
| B8 | trabalhado sem descontar intervalo | morto | marcacao › dia em aberto: sem agora nao tem trabalhado; com agora (so hoje) conta ate agora // ● marcacao › tr |
| B10 | dia nao util trabalhado nao vira credito | morto | saldoDoVinculo › hora extra em dia util soma; fim de semana trabalhado credita tudo |
| B11 | feriado ignorado em ehDiaDeTrabalho | morto | pendenciasDoVinculo › feriado, ausencia e fim de semana nao viram pendencia // ● situacaoDoDia › feriado do es |
| B12 | ajuste de banco fora do saldo | morto | saldoDoVinculo › dia em aberto nao entra no saldo; ajuste entra com sinal |
| B14 | bit de dia da semana trocado (segunda=0) | morto | pendenciasDoVinculo › admissao no meio do mes: nada antes da admissao; desligamento corta a janela // ● penden |
| B14b | dia da semana em fuso local (getDay) | morto | dias › dia da semana: 0 = domingo, 1 = segunda (2026-12-07 e segunda) // ● pendenciasDoVinculo › admissao no m |
| B15a | pendencia antes da admissao | morto | pendenciasDoVinculo › admissao no meio do mes: nada antes da admissao; desligamento corta a janela |
| B15b | pendencia depois do desligamento | morto | pendenciasDoVinculo › admissao no meio do mes: nada antes da admissao; desligamento corta a janela |
| B16 | lembrar nao idempotente | morto | pendencias › lembrar e idempotente e aparece como lembrado na lista |
| B17a | PONTO ligavel sem PESSOAS | morto | ModulosService: PONTO depende de PESSOAS › desligar PESSOAS com PONTO ligado: 409 // ● ModulosService: PONTO d |
| B18 | modulo desligado ainda responde | morto | modulo PONTO › escritorio sem o modulo PONTO: 403 em toda rota |
| B21a | teto: take sem +1 (nunca 422) | SOBREVIVEU, depois morto | novo: consultas em lote e teto › teto: 500 vinculos passam, 501 = 422 (a consulta pede teto + 1) |
| B21b | teto: sem 422 | morto | PontoLeitura: leitura em lote › acima do teto de vinculos: 422 com mensagem para filtrar por empresa |
| B23 | sem FOR UPDATE no vinculo (PUT concorrente) | SOBREVIVEU, depois morto | novo: PUT concorrente no mesmo dia (10 PUT x 3 dias) |
| B22 | travarVinculo sem escritorioId | SOBREVIVEU, depois morto | novo: escritorioId em toda consulta (defesa em profundidade alem da RLS) › cada consulta a tabela do ponto leva o es |
| B24a | observacao no alvo da auditoria | SOBREVIVEU, depois morto | novo: campos cifrados e auditoria › AAD canonico: tabela/coluna/id/escritorioId; alvo da auditoria e so o id |
| B24b | horario no alvo da auditoria | morto | marcacao do dia (PUT / DELETE) › PUT cria o dia com o formato do contrato e grava a auditoria sem horario |
| B24c | motivo no alvo da auditoria | SOBREVIVEU, depois morto | novo: campos cifrados e auditoria › AAD canonico: tabela/coluna/id/escritorioId; alvo da auditoria e so o id |
| B25a | console.log da observacao | SOBREVIVEU, depois morto | novo: Console // ● campos cifrados e auditoria › observacao e motivo nunca vao para log nem para mensagem de erro |
| B25b | erro de observacao ecoa valor | SOBREVIVEU, depois morto | novo: campos cifrados e auditoria › observacao e motivo nunca vao para log nem para mensagem de erro |
| B26a | AAD da observacao fixo | SOBREVIVEU, depois morto | novo: campos cifrados e auditoria › AAD canonico: tabela/coluna/id/escritorioId; alvo da auditoria e so o id |
| B26b | AAD do motivo sem escritorio | SOBREVIVEU, depois morto | novo: campos cifrados e auditoria › AAD canonico: tabela/coluna/id/escritorioId; alvo da auditoria e so o id |
| B29 | mes: pendencias ate o fim do mes (inclui hoje/futuro) | SOBREVIVEU, depois morto | novo: fuso de Sao Paulo (sexta 22:00 em SP ja e sabado em UTC) › mes: pendencias param em ontem (hoje e futuro do me |
| B30 | janela de pendencias 31 dias | SOBREVIVEU, depois morto | novo: fuso de Sao Paulo (sexta 22:00 em SP ja e sabado em UTC) › painel e pendencias usam o dia de SP; janela de 30  |
| B31 | EM_FERIAS olha LICENCA | morto | situacaoDoDia › ferias cobrindo o dia = EM_FERIAS; licenca cobrindo = AUSENTE (conta como ausencia) |
| B32a | saldo inclui marcacao antes da admissao | morto | saldoDoVinculo › admissao no meio do mes: so conta a partir do dia de admissao // ● saldoDoVinculo › marcacao  |
| B32b | saldo inclui dia futuro | SOBREVIVEU, depois morto | novo: saldoDoVinculo › dia futuro (depois de hoje) nao conta no saldo |
| B33 | saldo conta dia em aberto ate 23:59 | morto | saldoDoVinculo › dia em aberto nao entra no saldo; ajuste entra com sinal |
| B35 | saldo com jornada fixa 480 | SOBREVIVEU, depois morto | novo: saldoDoVinculo › dia util desconta a jornada do vinculo, nao 480 fixo |
| B36 | ausencia CANCELADA conta na leitura | SOBREVIVEU, depois morto | novo: consultas em lote e teto › ausencia cancelada nunca conta: na leitura e na trava de marcacao |
| B37 | sem no-store no painel (hoje) | morto | painel de hoje › GET /ponto/hoje: formato do contrato, sem cache, so o escritorio do token |
| B38 | hoje UTC na pendencias | SOBREVIVEU, depois morto | novo: fuso de Sao Paulo (sexta 22:00 em SP ja e sabado em UTC) › painel e pendencias usam o dia de SP; janela de 30  |
| B39 | hoje UTC no painel | morto | painel de hoje › marcacao do dia em aberto: trabalhadoHojeMin vem preenchido com o relogio |
| B40 | hoje UTC no gravar (dia futuro) | morto | marcacao do dia (PUT / DELETE) › erros do contrato: futuro, antes da admissao, ordem, intervalo incompleto, ob |
| B41 | minuto do dia em UTC | morto | hora › minuto do dia usa o relogio de Sao Paulo (UTC-3), nao o UTC |
| B42 | N+1 no painel (query por vinculo) | SOBREVIVEU, depois morto | novo: consultas em lote e teto › painel, banco e pendencias fazem o mesmo numero de consultas com 1 ou 300 vinculos |
| B43 | N+1 na leitura (query por vinculo) | morto | PontoLeitura: leitura em lote › numero de consultas nao cresce com o numero de vinculos |
| S1 | Vinculo (leitura) sem escritorioId | morto | escritorioId em toda consulta (defesa em profundidade alem da RLS) › cada consulta a tabela do ponto leva o es |
| S2 | DiaNaoUtil (leitura) sem escritorioId | morto | escritorioId em toda consulta (defesa em profundidade alem da RLS) › cada consulta a tabela do ponto leva o es |
| S3 | JornadaVinculo (leitura) sem escritorioId | morto | escritorioId em toda consulta (defesa em profundidade alem da RLS) › cada consulta a tabela do ponto leva o es |
| S4 | MarcacaoPonto (leitura) sem escritorioId | morto | escritorioId em toda consulta (defesa em profundidade alem da RLS) › cada consulta a tabela do ponto leva o es |
| S5 | AjusteBancoHoras (soma) sem escritorioId | morto | escritorioId em toda consulta (defesa em profundidade alem da RLS) › cada consulta a tabela do ponto leva o es |
| S6 | Ausencia (leitura) sem escritorioId | morto | escritorioId em toda consulta (defesa em profundidade alem da RLS) › cada consulta a tabela do ponto leva o es |
| S7 | AjusteBancoHoras (delete) sem escritorioId | morto | escritorioId em toda consulta (defesa em profundidade alem da RLS) › cada consulta a tabela do ponto leva o es |
| S8 | DiaNaoUtil (delete) sem escritorioId | morto | escritorioId em toda consulta (defesa em profundidade alem da RLS) › cada consulta a tabela do ponto leva o es |
| S9 | MarcacaoPonto (delete) sem escritorioId | morto | escritorioId em toda consulta (defesa em profundidade alem da RLS) › cada consulta a tabela do ponto leva o es |
| S10 | MarcacaoPonto (update) so por id | morto | escritorioId em toda consulta (defesa em profundidade alem da RLS) › cada consulta a tabela do ponto leva o es |
| S11 | LembretePonto (lista) sem escritorioId | morto | escritorioId em toda consulta (defesa em profundidade alem da RLS) › cada consulta a tabela do ponto leva o es |
| S12 | AjusteBancoHoras (lista) sem escritorioId | morto | escritorioId em toda consulta (defesa em profundidade alem da RLS) › cada consulta a tabela do ponto leva o es |
| S13 | Ausencia (trava marcacao) sem escritorioId | morto | escritorioId em toda consulta (defesa em profundidade alem da RLS) › cada consulta a tabela do ponto leva o es |
| S14 | Vinculo (ajustes) sem escritorioId | morto | escritorioId em toda consulta (defesa em profundidade alem da RLS) › cada consulta a tabela do ponto leva o es |
| S15 | Vinculo (jornada) sem escritorioId | morto | escritorioId em toda consulta (defesa em profundidade alem da RLS) › cada consulta a tabela do ponto leva o es |
| R1 | rota dinamica :vinculoId antes das fixas | morto | banco de horas › zero e recusado; equipe lista so vinculos do escritorio e ordena por saldo // ● feriados › cr |
| B9 | undefined | morto | saldoDoVinculo › admissao no meio do mes: so conta a partir do dia de admissao // ● saldoDoVinculo › dia em ab |
| B20 | undefined | morto | ModulosService: PONTO depende de PESSOAS › desligar PESSOAS com PONTO ligado: 409 |

## Banco (RLS e grants)

| # | Mutante | Resultado | Teste que caiu |
|---|---|---|---|
| Q-FORCE-JornadaVinculo | NO FORCE RLS em JornadaVinculo | morto | catalogo de RLS das tabelas do Ponto › ENABLE e FORCE ativos e a policy tenant_isolation existe em cada tabela |
| Q-FORCE-MarcacaoPonto | NO FORCE RLS em MarcacaoPonto | morto | catalogo de RLS das tabelas do Ponto › ENABLE e FORCE ativos e a policy tenant_isolation existe em cada tabela |
| Q-FORCE-AjusteBancoHoras | NO FORCE RLS em AjusteBancoHoras | morto | catalogo de RLS das tabelas do Ponto › ENABLE e FORCE ativos e a policy tenant_isolation existe em cada tabela |
| Q-FORCE-DiaNaoUtil | NO FORCE RLS em DiaNaoUtil | morto | catalogo de RLS das tabelas do Ponto › ENABLE e FORCE ativos e a policy tenant_isolation existe em cada tabela |
| Q-FORCE-LembretePonto | NO FORCE RLS em LembretePonto | morto | catalogo de RLS das tabelas do Ponto › ENABLE e FORCE ativos e a policy tenant_isolation existe em cada tabela |
| Q-POL-JornadaVinculo | policy removida de JornadaVinculo | morto | catalogo de RLS das tabelas do Ponto › ENABLE e FORCE ativos e a policy tenant_isolation existe em cada tabela |
| Q-POL-MarcacaoPonto | policy removida de MarcacaoPonto | morto | catalogo de RLS das tabelas do Ponto › ENABLE e FORCE ativos e a policy tenant_isolation existe em cada tabela |
| Q-POL-AjusteBancoHoras | policy removida de AjusteBancoHoras | morto | catalogo de RLS das tabelas do Ponto › ENABLE e FORCE ativos e a policy tenant_isolation existe em cada tabela |
| Q-POL-DiaNaoUtil | policy removida de DiaNaoUtil | morto | catalogo de RLS das tabelas do Ponto › ENABLE e FORCE ativos e a policy tenant_isolation existe em cada tabela |
| Q-POL-LembretePonto | policy removida de LembretePonto | morto | catalogo de RLS das tabelas do Ponto › ENABLE e FORCE ativos e a policy tenant_isolation existe em cada tabela |
| Q-G1 | GRANT UPDATE (tabela inteira) em AjusteBancoHoras | morto | grants do papel praxis_rh_app › AjusteBancoHoras e DiaNaoUtil: sem UPDATE (so entra e sai) |
| Q-G2 | GRANT UPDATE (motivo) em AjusteBancoHoras | SOBREVIVEU, depois morto | novo: grants do papel praxis_rh_app › UPDATE so nas colunas do contrato, em TODAS as colunas de cada tabela |
| Q-G3 | GRANT UPDATE (criadoPorId) em MarcacaoPonto | SOBREVIVEU, depois morto | novo: grants do papel praxis_rh_app › UPDATE so nas colunas do contrato, em TODAS as colunas de cada tabela |
| Q-G4 | GRANT UPDATE (escritorioId) em MarcacaoPonto | SOBREVIVEU, depois morto | novo: grants do papel praxis_rh_app › UPDATE so nas colunas do contrato, em TODAS as colunas de cada tabela |
| Q-G5 | GRANT DELETE em JornadaVinculo | morto | grants do papel praxis_rh_app › JornadaVinculo: sem DELETE; MarcacaoPonto: com DELETE |
| Q-G6 | GRANT UPDATE em LembretePonto | morto | grants do papel praxis_rh_app › LembretePonto: so SELECT e INSERT |
| Q-G7 | GRANT UPDATE em DiaNaoUtil | morto | grants do papel praxis_rh_app › AjusteBancoHoras e DiaNaoUtil: sem UPDATE (so entra e sai) |
| Q-G8 | GRANT UPDATE (vinculoId) em JornadaVinculo | SOBREVIVEU, depois morto | novo: grants do papel praxis_rh_app › UPDATE so nas colunas do contrato, em TODAS as colunas de cada tabela |
| Q-G9 | GRANT DELETE em LembretePonto | morto | grants do papel praxis_rh_app › LembretePonto: so SELECT e INSERT |

Sobreviventes receberam teste proprio e foram re-rodados: todos caem agora.
