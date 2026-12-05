# Mutantes de Ferias e Ausencias (backend)

Revisao de seguranca do item Ferias e Ausencias. Cada mutante altera uma linha (codigo ou banco), roda os testes que devem cair (unitarios de src/ferias, e2e ferias, corrida; RLS e grants nos mutantes de banco) e restaura. "Caiu" = teste que falhou.

| # | Mutante | Resultado | Teste que caiu |
|---|---|---|---|
| M1a | `exigirAusencia` sem `escritorioId` no where | SOBREVIVEU (a RLS escondia a linha), depois morto | novo: service.spec "lock do vinculo, leitura da ausencia, agenda e listagem filtram pelo escritorio" |
| M1b | `listar` sem `escritorioId` | SOBREVIVEU, depois morto | mesmo teste novo |
| M1c | `ausenciasAtivas` sem `escritorioId` | SOBREVIVEU, depois morto | mesmo teste novo |
| M2 | AAD da observacao com id e escritorio trocados | morto | service.spec "observacao e cifrada com o AAD da ausencia" |
| M2b | AAD da observacao com id fixo | morto | mesmo teste |
| M3 | `NO FORCE ROW LEVEL SECURITY` na Ausencia | morto | ferias-rls.e2e "ENABLE + FORCE e politica tenant_isolation" |
| M3b | `DISABLE ROW LEVEL SECURITY` | morto | ferias-rls.e2e (3 testes de isolamento e catalogo) |
| M4a | GRANT UPDATE em `tipo` | morto | grants.e2e "UPDATE so em inicio, fim, situacao, observacao e canceladoEm" |
| M4b | GRANT UPDATE na tabela inteira | morto | grants.e2e e ferias-rls.e2e |
| M4c | GRANT DELETE | morto | grants.e2e "SELECT e INSERT na tabela, sem DELETE" e ferias-rls.e2e "DELETE: negado" |
| M5a | observacao no alvo da auditoria (criar) | morto | service.spec "ferias nascem PREVISTA e a auditoria registra CRIOU sem a observacao" |
| M5b | `console.log(observacao)` em criar | SOBREVIVEU, depois morto | novo: service.spec "observacao fora de console, de erro e da auditoria" |
| M5c | mensagem 400 da observacao ecoa o valor | SOBREVIVEU, depois morto | mesmo teste novo |
| M5d | observacao no alvo da auditoria (alterar) | SOBREVIVEU, depois morto | mesmo teste novo |
| M6a | sem `FOR UPDATE` do vinculo (sem lock) | morto | ferias-corrida.e2e "dois POST simultaneos no mesmo periodo" |
| M6b | checagem de sobreposicao removida | morto | regras.spec (sobreposicao) |
| M7 | periodo cancelado conta na sobreposicao | morto | ferias.e2e "cancelada nao bloqueia novo periodo" |
| M8 | fim anterior ao inicio aceito | morto | regras.spec e service.spec "fim antes do inicio: 400" |
| M9 | limite de 30 dias frouxo | morto | regras.spec (total acima de 30) |
| M10a | maximo de fracoes 3 para 4 | morto | regras.spec (quarta fracao) |
| M10b | minimo de fracao 5 para 1 | morto | regras.spec (fracao de 4 dias) |
| M10c | fracao principal 14 para 10 | morto | regras.spec (14 dias na fracao principal) |
| M11 | ferias antes de 12 meses aceitas | morto | regras.spec (12 meses) |
| M12 | lock do vinculo sem `escritorioId` | SOBREVIVEU (RLS e FK composta cobrem), depois morto | novo: service.spec "lock do vinculo ... filtram pelo escritorio" |
| M13a | FERIAS sem dependencia de PESSOAS | morto | modulos.service.spec (2 testes) |
| M13b | desligar PESSOAS so checa o 1o dependente | morto | modulos.service.spec |
| M14 | registrar nao idempotente (REGISTRADA da 409) | morto | service.spec "registrar ja registrada: idempotente" |
| M15 | cancelar nao idempotente | morto | service.spec "cancelar ja cancelada: idempotente" |
| M16 | alterar cancelada aceito | morto | service.spec "ausencia cancelada nao muda: 409" |
| M17a | rotas de /ausencias sem `RequerModulo` | morto | ferias.e2e "escritorio sem FERIAS: 403" |
| M17b | saldo-ferias sem `RequerModulo` | SOBREVIVEU, depois morto | novo: ferias.e2e "escritorio sem FERIAS: saldo-ferias tambem responde 403" |
| M18 | DTO/calendario com nome de pessoa | morto | ferias.e2e "exatamente as chaves do DTO" |
| M19a | saldo com "hoje" em UTC | SOBREVIVEU, depois morto | novo: saldo-ferias.service.spec "usa o dia de Sao Paulo, nao o de UTC" |
| M20 | FALTA nasce PREVISTA | morto | regras.spec e service.spec (situacao inicial) |
| M21a | POST /ausencias sem no-store | SOBREVIVEU, depois morto | novo: ferias.e2e "escritas trazem Cache-Control no-store" |
| M21b | listar sem rastro LEU | morto | ferias.e2e "listar deixa rastro LEU" |
| M22 | rota fixa `calendario` depois de `:id` | equivalente | nao existe `GET /ausencias/:id`; so PATCH e POST levam `:id`, e o teste "rota fixa (200, nao 400 de UUID)" cobre a ordem. Mantida a ordem do contrato. |
| M23 | `situacaoDoVinculo` em UTC (regra "ferias so para vinculo ativo") | NAO testado aqui | a funcao e de Pessoas (`pessoas/regras`), coberta pelos testes de fuso daquele modulo. |

Sobreviventes (M1a, M1b, M1c, M5b, M5c, M5d, M12, M17b, M19a, M21a) receberam teste proprio e foram re-rodados: todos caem agora. Corrida: M6a falha em ferias-corrida (um 409 virou 201 sem o lock) e o codigo original passa as 5 repeticoes.
