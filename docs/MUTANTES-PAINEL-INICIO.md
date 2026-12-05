# Mutantes do Painel de Pessoas e Inicio agregado (backend)

Revisao de seguranca do item. Cada mutante altera uma linha (codigo ou banco), roda os testes que devem cair e restaura (`git checkout -- <arquivo>` ou SQL inverso). "Caiu" = teste que falhou. Banco de revisao: Postgres 16 efemero, papeis e RLS de producao.

Total: 50 mutantes. Equivalente: 1 (M14b). Sobreviventes que receberam teste novo: M1, M2, M3, M4, M5, M9 (e M9b), M12c, M22, M23, M35. Todos caem agora.

Licao registrada: a RLS esconde a falta de `escritorioId` no where nos testes e2e (o banco filtra do mesmo jeito), entao o isolamento de cada consulta precisa de teste unitario com tx falso (M1 a M5). Isso e o "teste unitario de escritorioId em cada consulta" que o contrato pede.

| # | Mutante | Resultado | Teste que caiu |
|---|---|---|---|
| M1 | `VinculosLeituraService.ativos` sem `escritorioId` no where | SOBREVIVEU (a RLS esconde no e2e), depois morto | vinculos-leitura.service.spec "filtra pelo escritorio e pela empresa, pega no maximo 501..." |
| M2 | `nomesDeVinculos` sem `escritorioId` | SOBREVIVEU, depois morto | vinculos-leitura.service.spec "em lote: 1 consulta de vinculos (com escritorio)..." |
| M3 | painel: busca da empresa-cliente sem `escritorioId` | SOBREVIVEU, depois morto | painel-pessoas.service.spec "empresaClienteId: confere no escritorio antes de tudo..." |
| M4 | `saldosEmLote` sem `escritorioId` | SOBREVIVEU, depois morto | saldo-ferias.service.spec "uma consulta so para todos os vinculos, filtrada pelo escritorio..." |
| M5 | consulta do gestor (`exigirGestor`) sem `escritorioId` | SOBREVIVEU, depois morto | vinculos.service.spec "atualizar com gestor: a consulta do gestor tambem filtra pelo escritorio" |
| M5b | `PedidosAusenciaService.listar` (usado pelo inicio) sem `escritorioId` | morto | pedidos-ausencia.service.spec "listar filtra pelo escritorio e so por pedidos" |
| M6 | gestor de outra empresa-cliente aceito (app) | morto | gestor-regras.spec "gestor de outra empresa-cliente: 422" |
| M7 | ciclo A<->B aceito | morto | gestor-regras.spec "ciclo de dois niveis..." |
| M8 | gestor = si mesmo aceito (app) | morto | gestor-regras.spec "o proprio vinculo como gestor: 422" |
| M9 | vinculo desligado ainda aparece (`vinculosAtivosEm` sem o OR de desligamento) | SOBREVIVEU, depois morto | painel-inicio.e2e "desligado ontem e admitido amanha ficam fora..." |
| M9b | vinculo admitido no futuro aparece (sem `lte` de admissao) | morto (mesmo teste novo) | painel-inicio.e2e "desligado ontem e admitido amanha ficam fora..." |
| M10 | contadores calculados depois do filtro de situacao e busca | morto | painel-pessoas.service.spec "contadores contam todos os ativos..." e "busca tambem nao mexe nos contadores" |
| M11 | teto de 500 ausente (`> 99999`) | morto | vinculos-leitura.service.spec "501 linhas = 422, sem decifrar nome; 500 passam" |
| M11b | teto errado: 500 exatos recusados (`>=`) | morto | mesmo teste |
| M12 | N+1 nos nomes do painel (um `nomesDeVinculos` por id) | morto | painel-pessoas.service.spec "nomes ... em uma leitura so" |
| M12b | idem, so com o teste de contagem de consultas | morto | painel-inicio-consultas.e2e "GET /pessoas/painel: mesmo numero de consultas com 3 e com 33" |
| M12c | N+1 nos nomes do inicio | SOBREVIVEU ao teste de contagem (o cenario nao tinha chegadas nem pedidos), depois morto | painel-inicio-consultas.e2e "GET /inicio: mesmo numero de consultas com 33 e com 36" (agora cada vinculo tem marcacao de hoje e pedido PEDIDA) |
| M12d | N+1 no saldo de ferias (um `saldosEmLote` por vinculo) | morto | painel-inicio-consultas.e2e (painel) |
| M13 | dia nao util (NAO_UTIL) conta como ausente | morto | painel-regras.spec "dia nao util..." e painel-pessoas.service.spec "dia nao util (NAO_UTIL) nao conta como ausente" |
| M14 | PONTO desligado ainda chama o Ponto no painel | morto | painel-pessoas.service.spec "PONTO desligado: nao chama o Ponto..." |
| M14b | PONTO desligado ainda devolve situacao do dia (painel) | EQUIVALENTE | sem Ponto o mapa do dia fica vazio e `situacaoDaLinha(null)` ja e null |
| M15 | FERIAS desligado ainda le e devolve saldo (painel) | morto | painel-pessoas.service.spec "FERIAS desligado: nao le saldo..." |
| M16 | inicio: PONTO desligado ainda chama o painel do dia | morto | inicio.service.spec "PONTO desligado: nao chama o Ponto..." |
| M16b | inicio: FERIAS desligado ainda decifra pedidos | morto | inicio.service.spec "FERIAS desligado: nao chama Ferias (nem decifra motivo)..." |
| M16c | inicio: PONTO desligado ainda chama pendencias | morto | inicio.service.spec "PONTO desligado..." |
| M17 | "Sem area" antes das outras areas | morto | painel-regras.spec "areas em ordem alfabetica, sem area por ultimo" |
| M18 | busca sem normalizar acento e caixa | morto | painel-regras.spec "busca por nome sem acento e sem caixa" |
| M19 | `empresaClienteId` de outro escritorio aceito (sem 404) | morto | painel-pessoas.service.spec "empresaClienteId: confere no escritorio antes de tudo..." |
| M20 | painel: dia em UTC em vez de Sao Paulo | morto | painel-pessoas.service.spec "usa o dia de Sao Paulo, nao o de UTC" |
| M20b | inicio: dia em UTC em vez de Sao Paulo | morto | inicio.service.spec "usa o dia de Sao Paulo, nao o de UTC" |
| M21 | `GET /pessoas/painel` grava LEU | morto | painel-inicio.e2e "GET /pessoas/painel nao grava LEU" |
| M22 | nome decifrado em `console.log` | SOBREVIVEU, depois morto | vinculos-leitura.service.spec "nome decifrado nunca vai para console" (inicio.service.spec cobre o servico do inicio) |
| M23 | 404 do painel ecoa o id da empresa | SOBREVIVEU, depois morto | painel-pessoas.service.spec (mensagem exata "nao encontrado") |
| M24 | auditoria LEU com o motivo no alvo | morto | pedidos-ausencia.service.spec "lista de pedidos com observacao deixa rastro LEU..." |
| M25 | chegadas sem ordenar por horario | morto | inicio.service.spec "chegadas: ... ordenadas por horario" |
| M26 | pendencias ja lembradas continuam na lista | morto | inicio.service.spec "pendencias: sem as ja lembradas..." |
| M27 | teto de 10 do inicio virou 100 | morto | inicio.service.spec (pedidos e pendencias cortam em 10) |
| M28 | motivo do pedido nunca devolvido | morto | inicio.service.spec "pedidos: pede so 10 ao service..." |
| M29 | rota `GET /pessoas/painel` declarada depois de `:id` | morto | painel-inicio.e2e (varios do painel: 400 do ParseUUIDPipe) |
| M30 | painel sem `Cache-Control: no-store` | morto | painel-inicio.e2e "admin: 200, sem cache..." |
| M31 | inicio sem `@RequerModulo(PESSOAS)` | morto | painel-inicio.e2e "sem sessao: 401; escritorio sem PESSOAS: 403" |
| M32 | inicio sem `no-store` | morto | painel-inicio.e2e "escritorio com modulos: formato, sem cache..." |
| M34 | CPF vazando no item do painel | morto | painel-pessoas.service.spec "item: so os campos do contrato, sem CPF, RG, telefone ou endereco" |
| M35 | mensagem 400 de area ecoa o valor digitado | SOBREVIVEU, depois morto | regras.spec "areaValida" |
| S1 | banco: CHECK `gestorVinculoId <> id` removido | morto | pessoas-vinculos-rls.e2e "gestor igual ao proprio vinculo e barrado pelo CHECK" |
| S2 | banco: gatilho de gestor da mesma empresa removido | morto | pessoas-vinculos-rls.e2e "gestor de outra empresa-cliente e barrado pelo gatilho..." |
| S3 | banco: CHECK de tamanho da area removido | morto | pessoas-vinculos-rls.e2e "area vazia ou com mais de 60 caracteres..." |
| S4 | banco: GRANT UPDATE na tabela Vinculo inteira | morto | grants.e2e "UPDATE negado na tabela inteira" e "UPDATE so em area, cargo, dataDesligamento e gestorVinculoId" |
| S5 | banco: GRANT UPDATE em `empresaClienteId` (furaria o gatilho) | morto | grants.e2e "UPDATE so em ..." (todas as colunas) |
| S6 | banco: UPDATE em `area` revogado | morto | grants.e2e "UPDATE so em ..." |

## Nao aplicavel ou nao mutado

- Papel sem permissao ver o motivo do pedido: so existem ADMIN e ANALISTA (enum `Papel`) e os dois tem o modulo PESSOAS; a barreira real e a sessao (401) e o modulo (M31). Se um papel novo nascer, o `/inicio` precisa de `@Papeis`.
- CSRF: `GET /pessoas/painel` e `GET /inicio` nao mudam estado (nao exigem token). O `PATCH /vinculos/:id` e o `POST /pessoas/:id/vinculos` usam o guard global, ja coberto por suites anteriores (nao mutei de novo).
- Corrida entre dois PATCH de gestor (A gestor de B e B gestor de A ao mesmo tempo): o ciclo e checado no app, sem lock; o banco nao barra ciclo de dois niveis. Risco baixo, registrado no relatorio.
