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

1. Pedido é feito pela equipe do escritório (o colaborador não tem login); aprovar e recusar são do ADMIN e do ANALISTA.
2. Pedido não bloqueia o período; a sobreposição só vale na aprovação.
3. Desfazer só antes do início do período.
4. Saldo exibido é a soma dos períodos aquisitivos abertos, em dias.
5. Sem notificação ao colaborador (não há e-mail nem push).
