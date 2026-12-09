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
- Decifra só nome (e o nome do gestor) e só depois de limitar a 2000 vínculos ativos (acima disso 422 pedindo `empresaClienteId`). Leitura em lote, **sem N+1** (teste de contagem de consultas). Nunca CPF, RG, telefone, endereço.
- Auditoria: lista não grava `LEU` (não decifra dado sensível além do nome).

## 3. `GET /inicio` (módulo `PESSOAS`; ADMIN e ANALISTA; `no-store`)

Resposta 200 `{ data, naEmpresa: { presentes, total } | null, atrasos | null, ausentes | null, pedidos | null, chegadas: [{ vinculoId, nome, iniciais, entrada, atrasado }], pedidosPendentes: [{ id, vinculoId, nome, tipo, inicio, fim, dias, motivo }], pendenciasPonto: [{ vinculoId, nome, dia, descricao }], lembretes: { atrasados, hoje, proximos7Dias } }`

- `naEmpresa`, `atrasos`, `ausentes` e `chegadas` vêm do Ponto; ficam `null`/`[]` se `PONTO` estiver desligado. `pedidos` e `pedidosPendentes` (até 10, mais próximos primeiro) vêm de Férias; `null`/`[]` se `FERIAS` desligado. `pendenciasPonto` (até 10) vêm do Ponto. `lembretes` é o resumo de `GET /lembretes/resumo` (sempre presente).
- `total` = vínculos ativos; `presentes` = PRESENTE + ATRASADO. `chegadas` = quem tem entrada hoje, ordenadas por `entrada`. `nome` decifrado, `iniciais` (até duas letras maiúsculas); `motivo` = a observação decifrada do pedido (pode conter dado de saúde: devolver só aqui e só para ADMIN/ANALISTA) ou nulo. `descricao` de pendência é texto fixo ("Entrada sem saída" ou "Sem registro"); a saudação e a data por extenso ficam no front.
- Um único `GET /inicio` com leitura em lote (sem N+1, teste de contagem de consultas). Teto de 2000 vínculos como no painel.

## 4. Erros e segurança

- 401 sem sessão, 403 módulo `PESSOAS` desligado, 422 acima de 2000 vínculos ativos sem filtro, 400 filtro inválido (texto fixo, sem ecoar). 404 genérico para `empresaClienteId` de outro escritório.
- Nome e motivo nunca em log, erro ou auditoria. Isolamento por escritório provado por e2e e teste unitário de `escritorioId` em cada consulta.

## 5. Decisões minhas para o dono revisar

1. `area` é texto livre por vínculo (sem tabela de áreas); gestor é outro vínculo da mesma empresa.
2. Dia não útil: sem situação (não conta como ausente).
3. Início devolve nome decifrado e motivo de pedido (que pode ter dado de saúde) só para ADMIN e ANALISTA.
4. Sem notificações e sem "bom dia" no servidor: texto de saudação é do front.


## Decisoes do dev (backend, 2026-12-05)

Registro dos desvios e das escolhas que o contrato deixou em aberto. Tudo que nao esta aqui segue o contrato.

1. **Modulo desligado nos contadores (desvio de forma):** `contadores.naEmpresa`, `atrasados` e `ausentes` vem `null` com PONTO desligado; `emFerias` vem `null` com FERIAS desligado. Filtro `situacao` que depende do modulo desligado (NA_EMPRESA, ATRASADO, AUSENTE, EM_FERIAS) devolve lista vazia, nao erro.
2. **Sem area:** `areas[].area` vem `null` (o front rotula "Sem area"). Ordem: nomes alfabeticos, nulo por ultimo.
3. **Totais de area:** `areas[].total` e `naEmpresa` contam a lista JA filtrada; so `contadores` no topo ignora o filtro.
4. **Inicio, pedidos:** `pedidosPendentes` reusa `PedidosAusenciaService.listar` (mesmo caminho da tela de pedidos). Isso decifra o motivo de ate 200 pedidos antes de cortar em 10, e grava leitura de texto na auditoria a cada carga do inicio. Desvio do "decifra so depois do teto": registrado para revisao.
5. **Inicio, pendencias:** entram so as pendencias ainda nao lembradas (as lembradas saem da lista). Descricao "Sem registro" (dia sem marcacao) ou "Entrada sem saida" (marcacao sem saida). Para isso `PendenciasService.pendencias` expoe `semRegistro` internamente; a API de pendencias do ponto nao muda.
6. **Inicio, chegadas:** todas as entradas de hoje, sem corte.
7. **Teto de 500:** o painel e o inicio herdam o 422 de `PontoLeitura` (vinculos ativos acima de 500). O inicio nao tem filtro de empresa, entao escritorio grande recebe 422 no inicio tambem. Risco para revisao com o dono.
8. **Gestor da mesma empresa:** garantido pelo app (422), nao pelo banco. A FK composta so garante o mesmo escritorio.
9. **Saldo de ferias em lote:** novo `SaldoFeriasService.saldosEmLote` (mesma regra de `saldoFerias`). Nao refatorei `ResumoAusenciasService.saldos`, que tem logica parecida.
10. **Teste de consultas:** o teste sem N+1 (`painel-inicio-consultas.e2e-spec.ts`) troca o PrismaService por um cliente com extensao de query so no teste. Nada muda em producao.

## Revisao (2026-12-05)

- Decisao 4 corrigida: o inicio agora pede so 10 pedidos ao `PedidosAusenciaService.listar` (parametro `limite`, corte no banco antes de decifrar). O LEU de `Ausencia` so e gravado quando algum motivo e devolvido, sem dado pessoal na linha.
- Decisao 8 reforcada: alem do 422 do app, um gatilho no banco (`Vinculo_gestor_mesma_empresa_trg`) barra gestor de outra empresa-cliente. `empresaClienteId` do vinculo nao tem grant de UPDATE (testado).
- Decisao do dono (decisao 7) executada em 2026-12-07 por pedido do proprio dono: o teto subiu de 500 para 2000 vinculos ativos (`LIMITE_VINCULOS`, constante unica do painel, do inicio e do Ponto). O 422 "muitos vinculos: filtre por empresa" continua acima do teto; nao ha filtro de empresa no inicio. Reverter e mudar a constante.
- Ciclo de gestor: so de dois niveis (A<->B). Ciclo A->B->C->A passa; o contrato pede so dois niveis.

## 5b. Indicadores de tempo em `GET /admissoes/inicio`

Os campos `indicadores.tempoMedianoDias` e `indicadores.semAbrirLink` (admissões, não o `GET /inicio` de pessoas deste documento) estão definidos em `docs/CONTRATO-INDICADORES-TEMPO.md`.
