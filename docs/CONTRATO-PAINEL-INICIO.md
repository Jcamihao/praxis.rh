# Contrato: Pessoas no painel e Início agregado (backend)

Fatia pedida pelo dono em 2026-12-05. Referência: `frontend/design/ref-dashboard/HANDOFF-DESIGN.md` (telas Pessoas e Início). **Depende** de Pessoas, Férias (incl. `docs/CONTRATO-PEDIDOS-AUSENCIA.md`) e Ponto, todos na `develop` quando esta fatia começar. Só backend. Reuse **serviços** dos módulos (`BancoHorasService`, `PainelHojeService`, `PendenciasService`, saldo de férias, ausências); não chame controller nem repita regra de cálculo.

## 1. Modelo (migration nova em `Vinculo`)

- `area` (texto 1 a 60, nulo = "Sem área") e `gestorVinculoId` (nulo; FK composta `(gestorVinculoId, escritorioId)` para `Vinculo`, `onDelete Restrict`; CHECK `gestorVinculoId <> id`; o gestor tem de ser da **mesma empresa-cliente**; sem ciclo de dois níveis: A gestor de B e B gestor de A é 422).
- `POST /pessoas/:id/vinculos` e `PATCH /vinculos/:id` aceitam `area?` e `gestorVinculoId?` (null limpa). Grant de UPDATE nas duas colunas. `VinculoDto` ganha `area` e `gestorVinculoId`. Testes de RLS e grants atualizados.

## 2. `GET /pessoas/painel` (módulo `PESSOAS`; ADMIN e ANALISTA; `no-store`; declarada antes de `:id`)

Query: `situacao?=TODOS|NA_EMPRESA|ATRASADO|AUSENTE|EM_FERIAS` (padrão TODOS; NA_EMPRESA = presentes + atrasados), `busca?` (nome, cargo ou id do vínculo, sem acento e sem caixa), `empresaClienteId?`.

Resposta 200:
`{ data, contadores: { todos, naEmpresa, atrasados, ausentes, emFerias }, areas: [{ area, total, naEmpresa, itens: [{ pessoaId, vinculoId, nome, cargo, situacaoDia, entrada, atrasoMin, dataAdmissao, gestor: { vinculoId, nome } | null, saldoFeriasDias, bancoHorasMin }] }] }`

- Só vínculos **ativos** hoje. `situacaoDia`: `PRESENTE | ATRASADO | AUSENTE | EM_FERIAS` (a mesma regra do `PainelHojeService`; `NAO_UTIL` do Ponto aparece como `AUSENTE`? **não**: dia não útil devolve `situacaoDia: null` e não conta em ausentes). `entrada` em `HH:MM` ou nulo. `saldoFeriasDias` e `bancoHorasMin` nulos quando o módulo `FERIAS` ou `PONTO` do escritório estiver desligado (campos continuam presentes, valor nulo).
- Áreas em ordem alfabética, "Sem área" por último; itens por nome. Contadores calculados **antes** do filtro de situação e busca (a barra de filtros mostra os totais fixos), mas com o filtro de `empresaClienteId`.
- Decifra só nome (e o nome do gestor) e só depois de limitar a 500 vínculos ativos (acima disso 422 pedindo `empresaClienteId`). Leitura em lote, **sem N+1** (teste de contagem de consultas). Nunca CPF, RG, telefone, endereço.
- Auditoria: lista não grava `LEU` (não decifra dado sensível além do nome).

## 3. `GET /inicio` (módulo `PESSOAS`; ADMIN e ANALISTA; `no-store`)

Resposta 200 `{ data, naEmpresa: { presentes, total } | null, atrasos | null, ausentes | null, pedidos | null, chegadas: [{ vinculoId, nome, iniciais, entrada, atrasado }], pedidosPendentes: [{ id, vinculoId, nome, tipo, inicio, fim, dias, motivo }], pendenciasPonto: [{ vinculoId, nome, dia, descricao }], lembretes: { atrasados, hoje, proximos7Dias } }`

- `naEmpresa`, `atrasos`, `ausentes` e `chegadas` vêm do Ponto; ficam `null`/`[]` se `PONTO` estiver desligado. `pedidos` e `pedidosPendentes` (até 10, mais próximos primeiro) vêm de Férias; `null`/`[]` se `FERIAS` desligado. `pendenciasPonto` (até 10) vêm do Ponto. `lembretes` é o resumo de `GET /lembretes/resumo` (sempre presente).
- `total` = vínculos ativos; `presentes` = PRESENTE + ATRASADO. `chegadas` = quem tem entrada hoje, ordenadas por `entrada`. `nome` decifrado, `iniciais` (até duas letras maiúsculas); `motivo` = a observação decifrada do pedido (pode conter dado de saúde: devolver só aqui e só para ADMIN/ANALISTA) ou nulo. `descricao` de pendência é texto fixo ("Entrada sem saída" ou "Sem registro"); a saudação e a data por extenso ficam no front.
- Um único `GET /inicio` com leitura em lote (sem N+1, teste de contagem de consultas). Teto de 500 vínculos como no painel.

## 4. Erros e segurança

- 401 sem sessão, 403 módulo `PESSOAS` desligado, 422 acima de 500 vínculos ativos sem filtro, 400 filtro inválido (texto fixo, sem ecoar). 404 genérico para `empresaClienteId` de outro escritório.
- Nome e motivo nunca em log, erro ou auditoria. Isolamento por escritório provado por e2e e teste unitário de `escritorioId` em cada consulta.

## 5. Decisões minhas para o dono revisar

1. `area` é texto livre por vínculo (sem tabela de áreas); gestor é outro vínculo da mesma empresa.
2. Dia não útil: sem situação (não conta como ausente).
3. Início devolve nome decifrado e motivo de pedido (que pode ter dado de saúde) só para ADMIN e ANALISTA.
4. Sem notificações e sem "bom dia" no servidor: texto de saudação é do front.
