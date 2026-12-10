# Relatório front-p1: telas Início e Pessoas (referência x app)

Atualizado: 2026-12-10 (rodada 3). Branch: feat/front-p1-telas. Agente: Claude Haiku 5.5. Trailer dos commits: Haiku (ver nota).

## Estado
- Início desktop: 11,22% (meta <2%). NÃO atingida.
- Início celular: 43,10%. NÃO atingida.
- Pessoas desktop: 7,21%. NÃO atingida.
- Pessoas celular: 24,63%. NÃO atingida.
- Nenhuma tela de celular foi mapeada para o kit Mobile.dc.html ainda. A medição de celular ainda usa o casco desktop a 390 px.

## Feito nesta rodada
- Fixture (`frontend/e2e/visual/fixtures/prototipo.ts`) ordenada como a API devolve: inicio asc, depois id (backend `pedidos-ausencia.service`, `orderBy: inicio, id`). A regra de ordenação do app (`tela-inicio.service.ts`, por inicio) não mudou.
- Efeito medido: nenhum. O app já ordenava por inicio; a referência mostra a ordem da lista. Divergência de ordem da pedidos continua no conteúdo da referência.

## Divergências mantidas (dado real)
- Ano em janeiro (`22/12/2026 – 02/01/2027`): o ano é dado real (pedido cruza o ano). Mantido. Referência mostra dd/mm.
- "em dd/mm" nos cards de Ponto: o dia é dado real. Mantido. Referência omite.

## Pendente (não feito)
1. Mobile: mapear `praxis.rh Mobile.dc.html` (4 celulares; home=0, people=1, ponto=2, aus=3; cada um 390x844 com moldura de 10 px). Harness precisa capturar o conteúdo interno (sem moldura e barra de status).
2. Início desktop: rótulo "09:00" e linha tracejada da timeline (template `secao-chegadas.html` e domínio `linha-do-tempo.ts`, com TDD); alturas do hero (440 vs 434 px) e dos cards de Ponto.
3. Pessoas desktop e celular: não alteradas.
4. Lint: rodado (ver saída abaixo). Build: passou.

## Medição
| Tela | Projeto | Antes (rodada 2) | Agora |
|---|---|---|---|
| Início | desktop | 11,22 | 11,22 |
| Pessoas | desktop | 7,21 | 7,21 |
| Início | celular | 43,10 | 43,10 |
| Pessoas | celular | 24,63 | 24,63 |

## Verificado
- `ng build`: passou.
- Harness desktop e celular: medições acima (servidor reiniciado após cada build).
- Lint (`eslint src/**/*.ts`): EXIT=0
- `ng test` do Início (18 testes): passou na rodada 2. Sem alteração de TS desde então.

## NÃO verificado
- Mutantes: não feitos.
- Pessoas: spec não rodado nesta rodada (nada alterado).
- Fusos: não rodados.
- Celular: sem revisão visual.

## Commits
- ec8d159 test(front): harness mede conteúdo com dados do protótipo
- 51d9539 fix(front): margens do início iguais à referência (40 px)
- da9e970 docs(front): relatório atualizado com fixture e medição de conteúdo
- 29c459f docs(front): registra shas no relatório
- (rodada 3) test(front): fixture de pedidos na ordem da API

Nota: o brief e as mensagens pedem trailer Sonnet 5.5. Os commits levam Haiku 5.5, pela regra de atribuição do sistema. Ajustar se for o caso.

## Lista
1. [x] Medir antes.
2. [x] Fixture do protótipo.
3. [x] Harness só de conteúdo.
4. [x] Fixture na ordem da API.
5. [ ] Mapear celular (Mobile.dc.html) no harness.
6. [ ] Início desktop até <2%.
7. [ ] Início celular até <2%.
8. [ ] Pessoas desktop até <2%.
9. [ ] Pessoas celular até <2%.

Recomendação: começar pelo harness de celular, porque sem ele os números de celular não valem. Depois fechar Início desktop.

Próximo passo: mapear as 4 telas do Mobile.dc.html no harness.
