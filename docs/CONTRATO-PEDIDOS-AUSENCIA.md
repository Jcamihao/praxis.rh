# Contrato: pedidos de ausência (aceitar e recusar), saldos e resumo (backend)

Fatia pedida pelo dono em 2026-12-05 ("backend do que o design pede e não existe"). Referência: `frontend/design/ref-dashboard/HANDOFF-DESIGN.md` (telas Ausências e Início: "Pedidos", "Calendário", "Saldos"). Estende o módulo `FERIAS` (`docs/CONTRATO-FERIAS.md`, já na `develop`). Só backend.

## 1. Modelo (migration nova em `Ausencia`)

- `situacao` ganha **`PEDIDA`** (aguardando decisão) e **`RECUSADA`** (CHECK ampliado). Fluxo: pedido nasce `PEDIDA`; **aprovar** leva a `PREVISTA` (FERIAS, LICENCA) ou `REGISTRADA` (demais tipos), as mesmas regras de hoje; **recusar** leva a `RECUSADA`.
- Novas colunas: `origem` (`DIRETA | PEDIDO`, padrão DIRETA; linhas atuais ficam DIRETA), `decididoPorId` e `decididoEm` (nulos até decidir), `motivoRecusa` (opcional, até 200, **cifrado**, AAD `Ausencia|motivoRecusa|<id>|<escritorioId>`).
- `PEDIDA` e `RECUSADA` **não contam** na sobreposição de períodos (só PREVISTA e REGISTRADA contam); pedido pode ser feito sobre período livre e a checagem de sobreposição e das regras de férias roda de novo ao **aprovar**, sob o lock do vínculo (409 se, nesse meio-tempo, outro período ocupou as datas).
- Grants: UPDATE nas novas colunas `situacao, origem, decididoPorId, decididoEm, motivoRecusa` além das atuais. Testes de catálogo de RLS e grants atualizados.

## 2. Rotas (módulo `FERIAS`; ADMIN e ANALISTA; `no-store`; fixas antes das dinâmicas)

| Rota | Corpo / query | Resposta |
|---|---|---|
| `POST /ausencias/pedidos` | `{ vinculoId, tipo, inicio, fim, observacao? }` (observacao = motivo, cifrado como hoje) | 201 DTO `situacao: PEDIDA, origem: PEDIDO`. Valida formato, vínculo e regras objetivas de férias (30 dias, fracionamento, 12 meses) já no pedido; sobreposição só na aprovação |
| `GET /ausencias/pedidos` | `situacao?=PEDIDA\|RECUSADA\|TODAS` (padrão PEDIDA), `empresaClienteId?` | 200 `{ itens: DTO[] }` até 200, ordem `inicio` asc |
| `POST /ausencias/:id/aprovar` | vazio | 200 DTO (de PEDIDA vira PREVISTA/REGISTRADA; grava `decididoPorId/Em`) |
| `POST /ausencias/:id/recusar` | `{ motivo? }` | 200 DTO (RECUSADA) |
| `POST /ausencias/:id/desfazer-decisao` | vazio | 200 DTO: volta uma decisão (`APROVADA`→ PREVISTA/REGISTRADA de origem PEDIDO, ou RECUSADA) para PEDIDA, limpando decisão e motivo. Só se a ausência é de origem PEDIDO e **não começou** (inicio > hoje, dia civil de São Paulo); senão 409 |
| `GET /ausencias/resumo` | `empresaClienteId?` | 200 `{ pedidos, emFeriasAgora, comAtestadoAgora }` (pedidos = PEDIDA; "agora" = hoje cai dentro de PREVISTA/REGISTRADA do tipo FERIAS / ATESTADO) |
| `GET /ausencias/saldos` | `limite?=4` (1 a 50), `empresaClienteId?` | 200 `{ itens: [{ vinculoId, saldoDias }] }` por saldo de férias desc (só vínculos ativos com saldo > 0; soma dos períodos aquisitivos abertos; leitura em lote, sem N+1) |
| `GET /ausencias/calendario` | `de`, `ate` (AAAA-MM-DD, janela de até 92 dias) **ou** `mes` como hoje; `empresaClienteId?` | 200 `{ itens: [{ id, vinculoId, tipo, inicio, fim, situacao }] }` com PEDIDA, PREVISTA e REGISTRADA que cruzam a janela (RECUSADA e CANCELADA ficam fora). Mantém o formato antigo quando chamado com `mes` |

DTO ganha `origem`, `decididoEm` (ou nulo) e `motivoRecusa` (decifrado, ou nulo; só nas rotas de pedidos e de decisão). Aprovar, recusar e desfazer são idempotentes no sentido do estado final: repetir a mesma decisão devolve 200 com o mesmo resultado; decidir um pedido já decidido de forma **oposta** é 409 (usar desfazer antes).

## 3. Erros e segurança

- 400 texto fixo sem ecoar valor (mesmas regras de hoje mais janela de calendário inválida ou maior que 92 dias). 404 genérico para id/vínculo de outro escritório. 409: sobreposição na aprovação, decisão oposta, desfazer depois do início, ausência cancelada.
- Auditoria na mesma transação em toda escrita (pedir, aprovar, recusar, desfazer), sem observação nem motivo na linha; reaproveitar ações existentes e registrar a escolha.
- `observacao` e `motivoRecusa` nunca em log, erro ou auditoria. Fuso America/Sao_Paulo e relógio injetável.

## 4. Decisões minhas para o dono revisar

1. Pedido é feito pela equipe de RH da conta (o colaborador não tem login); aprovar e recusar são do ADMIN e do ANALISTA.
2. Pedido não bloqueia o período; a sobreposição só vale na aprovação.
3. Desfazer só antes do início do período.
4. Saldo exibido é a soma dos períodos aquisitivos abertos, em dias.
5. Sem notificação ao colaborador (não há e-mail nem push).

## Decisoes do dev

Registro do que foi decidido na implementacao (2026-12-05). Onde o contrato era silencioso, a escolha esta aqui; para o dono revisar.

1. **Auditoria sem acao nova**: pedir = `CRIOU`, aprovar = `APROVOU`, recusar = `CANCELOU`, desfazer = `ALTEROU`, leitura com observacao ou motivo = `LEU`. Nenhuma entrada nova em `ACOES`.
2. **Sem aplicar a sobreposicao no pedido**: pedido e aprovacao validam fracionamento, 30 dias e 12 meses, mas so PREVISTA e REGISTRADA entram nessas contas (pedido pendente nao ocupa). A sobreposicao so roda na aprovacao.
3. **PATCH em pedido**: `PATCH /ausencias/:id` em PEDIDA ou RECUSADA devolve 409 (o contrato nao dizia). Datas de pedido mudam por recusar e pedir de novo.
4. **TODAS** em `GET /ausencias/pedidos` = todas as situacoes de origem PEDIDO, inclusive as aceitas (leitura literal do contrato).
5. **Idempotencia**: recusar pedido ja recusado devolve 200 e mantem o motivo antigo (o novo e ignorado). Desfazer pedido ja PEDIDA devolve 200. Aprovar ja aceito devolve 200.
6. **Ausencia direta** (origem DIRETA) em aprovar, recusar ou desfazer: 409 `ausencia nao e pedido`.
7. **Calendario por janela** (`de`/`ate`): mesmo teto de 200 itens da lista; sem `dias`, sem observacao. `mes` e `de`/`ate` nao combinam (400). Resposta de `mes` continua com `dias` e `itens`.
8. **Calendario `mes`** passou a excluir RECUSADA (antes nao existia RECUSADA, entao o formato e o mesmo).
9. **Saldo** (`GET /ausencias/saldos`): soma `saldo` de todos os periodos que `saldoFerias` devolve para o vinculo, o mesmo calculo de `GET /vinculos/:id/saldo-ferias`. Ponto de atencao: se ha ferias marcadas em periodo ainda nao completo, o periodo entra no saldo. Dono decide se o saldo deve contar so periodos completos.
10. **Saldo individual** (`saldo-ferias.service`) passou a contar so PREVISTA e REGISTRADA (antes contava tudo fora de CANCELADA, o que pegaria pedido pendente).
11. **Grant de UPDATE em `origem`**: incluido porque o contrato pediu. O service nunca altera `origem`; sugiro tirar a coluna do grant numa proxima migration.
12. **`motivoRecusa` so nas rotas de pedido e de decisao** (DTO de pedido). Nas rotas antigas o campo nao aparece. `origem` e `decididoEm` aparecem em todas as respostas de ausencia (campo novo, aditivo).
13. **`ferias.e2e-spec.ts`**: a lista de chaves do DTO ganhou `origem` e `decididoEm` (mudanca aditiva exigida pelo contrato).
14. **Rotas novas em controllers separados** (`PedidosAusenciaController`, `ResumoAusenciasController`, ambos com prefixo `ausencias`); rotas fixas declaradas antes das dinamicas dentro de cada um.
15. **Trava**: aprovar, recusar e desfazer travam o vinculo (`FOR UPDATE`) e releem a linha depois do lock.
16. **Banco de teste**: container local na porta 127.0.0.1:5439 (5437 estava ocupada por outro container do projeto).
