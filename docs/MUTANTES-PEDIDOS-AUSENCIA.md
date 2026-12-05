# Mutantes dos pedidos de ausencia, saldos e resumo (backend)

Revisao de seguranca do item Pedidos de ausencia. Cada mutante altera uma linha (codigo ou banco), roda as suites (unitarios de src/ferias, e2e pedidos, corrida, RLS, grants, ferias) e restaura. "Caiu" = teste que falhou. Mutantes de banco rodam por SQL no container de teste e sao desfeitos em seguida.

## Mutantes de codigo

| # | Mutante | Resultado | Teste que caiu |
|---|---|---|---|
| M1a | listar pedidos sem `escritorioId` no where | SOBREVIVEU, depois morto | novo: pedidos-ausencia.service.spec "listar filtra pelo escritorio e so por pedidos" |
| M1b | resumo sem `escritorioId` | morto | resumo-ausencias.service.spec "conta pedidos pendentes..." |
| M1c | saldos (vinculos) sem `escritorioId` | morto | resumo-ausencias.service.spec "filtro de empresa vai para as duas consultas" |
| M1d | saldos (ferias) sem `escritorioId` | morto | mesmo teste |
| M1e | calendario por janela sem `escritorioId` | SOBREVIVEU, depois morto | novo: ausencias.service.spec "calendario filtra pelo escritorio e so por pedida, prevista e registrada" |
| M1f | calendario `mes` sem `escritorioId` | SOBREVIVEU, depois morto | mesmo teste novo |
| M1g | leitura da ausencia sem `escritorioId` | morto | ausencias.service.spec "lock do vinculo, leitura da ausencia, agenda e listagem filtram pelo escritorio" |
| M1h | updateMany do aprovar sem `escritorioId` | morto | pedidos-ausencia.service.spec aprovar ATESTADO |
| M2 | AAD do motivoRecusa com escritorio fixo | SOBREVIVEU, depois morto | novo: "motivo da recusa usa o AAD canonico Ausencia\|motivoRecusa\|id\|escritorioId ao cifrar e ao decifrar" |
| M3a | motivo concatenado no alvo da auditoria | morto | service.spec "recusa com motivo ... auditoria sem o texto" |
| M3b | motivo em `console.log` | SOBREVIVEU, depois morto | novo: "motivo fora de console, de erro e da auditoria" |
| M3c | mensagem 400 de texto livre ecoa o valor | morto | ausencias.service.spec "observacao fora de console, de erro e da auditoria" |
| M5a | PEDIDA conta na sobreposicao | morto | resumo spec (filtro de situacoes) e pedidos spec |
| M5b | RECUSADA conta na sobreposicao | morto | pedidos-ausencia.service.spec "pedido recusado: 409 ..." |
| M6 | aprovar sem revalidar sobreposicao | morto | service.spec "periodo que cruza ausencia aprovada: 409 e nada gravado" |
| M7 | aprovar sem nenhuma validacao | morto | mesmo teste |
| M7b | aprovar trata FERIAS como ATESTADO (regra de ferias ignorada) | SOBREVIVEU, depois morto | novo: "regra de ferias e revalidada na aprovacao: FERIAS pedida acima de 30 dias = 400" |
| M8a | recusar aceita pedido ja aprovado | morto | service.spec "ja recusado: 200 ...; aceito: 409" |
| M8b | aprovar aceita pedido recusado | morto | service.spec "pedido recusado: 409 (decisao oposta)" |
| M9a | desfazer: `<=` vira `<` (inicio hoje aceito) | SOBREVIVEU, depois morto | novo: "aprovada que comeca hoje (dia civil de Sao Paulo): 409; amanha: volta a PEDIDA" |
| M9b | desfazer depois do inicio aceito | morto | service.spec "aprovada com inicio ja passado: 409" |
| M10 | aprovar, recusar ou desfazer de ausencia DIRETA aceito | morto | service.spec "ausencia lancada direto (origem DIRETA) nao e pedido: 409" |
| M11a | aprovar ja aceito deixa de ser idempotente | morto | service.spec "ja aprovado: 200 com o mesmo resultado" |
| M11b | recusar ja recusado deixa de ser idempotente | morto | service.spec "ja recusado: 200" |
| M11c | desfazer pendente deixa de ser idempotente | morto | service.spec "ja pendente: 200 como esta" |
| M12a | calendario inclui RECUSADA | morto | ausencias.service.spec (novo, filtro de situacoes) |
| M12b | calendario inclui CANCELADA | morto | mesmo teste |
| M13a | janela maior que 92 dias aceita | morto | pedidos-regras.spec "janela de exatamente 92 dias passa; 93 dias: 400" |
| M13b | janela de 93 dias aceita | morto | mesmo teste |
| M14 | saldos com consulta extra por vinculo (N+1) | SOBREVIVEU, depois morto | resumo spec "lote: uma consulta de vinculos e uma de ferias" agora tambem exige `count` nunca chamado |
| M15 | saldo inclui vinculo desligado | morto (apos corrigir mutante invalido) | resumo spec "soma o saldo dos periodos abertos; so vinculo ativo" |
| M16 | resumo com dia em UTC | SOBREVIVEU, depois morto | novo: resumo spec "\"agora\" usa o dia de Sao Paulo, nao o de UTC" |
| M16b | saldos com dia em UTC | SOBREVIVEU, depois morto | novo: resumo spec "usa o dia de Sao Paulo, nao o de UTC (22h de 01/06 em SP = 02/06 em UTC)" |
| M17a | resumo conta pedidos de qualquer origem ou situacao | morto | resumo spec "conta pedidos pendentes..." |
| M17b | "em ferias agora" conta situacao fora de PREVISTA e REGISTRADA | SOBREVIVEU, depois morto | novo: resumo spec "so conta periodos que ocupam o vinculo" |
| M18a | `@RequerModulo('FERIAS')` fora dos pedidos | morto | e2e pedidos "escritorio sem FERIAS: 403" |
| M18b | `@RequerModulo('FERIAS')` fora de resumo e saldos | morto | mesmo teste |
| M19a | no-store fora do aprovar | SOBREVIVEU, depois morto | novo: e2e "pedir, aprovar, desfazer e recusar respondem no-store" |
| M19b | no-store fora dos saldos | morto | e2e "pedidos, resumo, saldos e calendario por janela: Cache-Control no-store" |
| M19c | no-store fora do pedir | SOBREVIVEU (junto de M19a), depois morto | mesmo teste novo |
| M19d | no-store fora do recusar | SOBREVIVEU (junto de M19a), depois morto | mesmo teste novo |
| M20 | `FOR UPDATE` do vinculo removido | morto | e2e corrida "aprovar x lancar ausencia direta no mesmo periodo (5 rodadas)" |
| M20b | `FOR UPDATE` removido e guarda `situacao: 'PEDIDA'` removida dos updateMany | morto | e2e corrida: aprovar x recusar, dois aprovar e aprovar x ausencia direta (3 testes caem) |
| M21 | observacao do pedido em `console.log` | SOBREVIVEU, depois morto | novo: "observacao do pedido fora de console, de erro e da auditoria (pedir)" |
| M22 | rota fixa declarada depois de `:id` | equivalente | nao existe `GET /ausencias/:id` (so PATCH e POST levam `:id`), e `POST /ausencias/pedidos` tem outra profundidade que `POST /ausencias/:id/aprovar`. A ordem do contrato foi mantida. |

Aviso de metodo: no primeiro lote de reinicio, o mutante M15 foi gerado com erro de sintaxe (TS1005) e o harness o contou como sobrevivente; foi refeito de forma valida e morreu. Um mutante que nao compila nao conta.

## Mutantes de banco

| # | Mutante | Resultado | Teste que caiu |
|---|---|---|---|
| D1 | `NO FORCE ROW LEVEL SECURITY` em Ausencia | morto (so pela suite ferias-rls) | ferias-rls "ENABLE + FORCE e politica tenant_isolation" |
| D2 | `DISABLE ROW LEVEL SECURITY` | morto | pedidos-ausencia-rls "B nao altera motivoRecusa de pedido de A" |
| D3 | GRANT UPDATE em `origem` | morto | grants "UPDATE so em ... (origem nao muda; conferido em todas as colunas)" |
| D4 | GRANT UPDATE na tabela inteira | morto | mesmo teste de grants |
| D5 | GRANT UPDATE em `vinculoId` | morto | mesmo teste de grants |
| D6 | GRANT DELETE | morto | grants "SELECT e INSERT na tabela, sem DELETE" |
| D7 | CHECK `Ausencia_pedido_check` removido | morto | pedidos-ausencia-rls "PEDIDA com origem DIRETA e recusada" |
| D8 | CHECK `Ausencia_decisao_check` removido | morto | pedidos-ausencia-rls "decididoPorId sem decididoEm e recusado" |
| D9 | FK composta de `decididoPorId` removida | morto | pedidos-ausencia-rls "decididoPorId de usuario de outro escritorio e recusado" |
| D10 | CHECK `Ausencia_origem_check` removido | SOBREVIVEU, depois morto | novo: pedidos-ausencia-rls "origem fora da lista (ex.: OUTRA) e recusada" |

O UPDATE de `origem` ja tinha sido retirado do grant pela migration 20261208110000_ausencia_sem_update_origem (commit 0eb5136, revisao anterior); D3 confirma que o teste de grants cai se alguem devolver o privilegio. A corrida aprovar x recusar e aprovar x ausencia direta esta em test/pedidos-ausencia-corrida.e2e-spec.ts (commit 82ee66f): 5 rodadas cada, um vence e o outro recebe 409.

## Decisao do dono (nao alterada)

Saldo de ferias (`GET /ausencias/saldos`): soma o saldo de todos os periodos aquisitivos que `saldoFerias` devolve, inclusive um periodo ainda nao completo que ja tenha ferias marcadas. Mesma conta de `GET /vinculos/:id/saldo-ferias`. Decidir se o saldo deve contar so periodos completos fica com o dono.

Sobreviventes: M1a, M1e, M1f, M2, M3b, M7b, M9a, M14, M16, M16b, M17b, M19a/c/d, M21 e D10 receberam teste proprio e foram re-rodados: todos caem agora. Commits de teste: ver `git log develop..feat/pedidos-ausencia` (prefixo test(ferias)).
