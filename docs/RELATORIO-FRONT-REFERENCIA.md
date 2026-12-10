# Relatório front-p1: telas Início e Pessoas (referência x app)

Data: 2026-12-10. Branch: feat/front-p1-telas. Executou: agente Claude Haiku 5.5.

## Status
- Nenhuma tela foi reescrita nesta rodada. Início e Pessoas seguem como estão.
- Harness estendido: passou a medir Pessoas (além de topo e Início) em desktop e celular.

## Medição (harness, 2026-12-10, antes da mudança de código)
| Região | Desktop % diferente | Celular % diferente |
|---|---|---|
| Topo (moldura) | 6,98 | 79,74 |
| Início | 59,90 | 91,09 |
| Pessoas | 62,76 | 96,28 |

Alturas: Início referência 1515 px x app 900 px (desktop). Pessoas referência 2073 px x app 900 px. Celular: Início referência 2792 px, Pessoas 3669 px; app 844 px.

## Causas (verificadas nos PNGs em e2e/visual/saida)
1. Dados: o harness mocka a API com 500. O app mostra "Não deu para carregar o início". A referência mostra dados semeados. Sem fixture igual ao protótipo, a área de dados nunca bate. Brief pede dados semeados: falta montar fixture no harness.
2. Layout: Início da referência tem hero escuro alto (saudação e 4 linhas de número) e seções 01 Chegadas, 02 Pedidos, 03 Ponto. App mostra só barra de saudação e erro.
3. Topo: referência tem 4 itens de navegação (Início, Pessoas, Ponto, Ausências). App tem dropdowns (Admissões, Cadastros, Tempo, Folha, Lembretes). Essa diferença está em compartilhado/moldura, que o brief proíbe tocar. Por isso o topo sozinho não fecha <2% nesta rodada.
4. Altura: o app mede 900 px (viewport) e a referência é página inteira. Screenshot full page do app não cresce porque o layout usa altura fixa com scroll interno. Ajustar na tela, não no harness.

## NÃO verificado
- Nenhuma tela com diff < 2%. Meta do brief não atingida.
- Mutantes, TDD e specs: não rodados (sem código alterado).
- build (ng build) passou, com avisos de orçamento de SCSS que já existiam (ponto, moldura, admissões, configurações, ausências).
- lint e vitest: não rodados nesta rodada.
- Telas Início e Pessoas no celular: medidas, não revisadas visualmente.

## Lacunas de back e dúvidas de produto
- Nenhuma levantada ainda. Antes de reescrever, definir: (a) fixture do harness com dados do protótipo (quem escreve, onde fica); (b) se o topo pode mudar nesta rodada, já que o brief proíbe moldura.

## Lista
1. [x] Medir Início e Pessoas (desktop e celular) antes.
2. [ ] Decidir fixture de dados semeados no harness.
3. [ ] Decidir se topo (moldura) entra nesta rodada.
4. [ ] Reescrever Início (template e SCSS) até diff < 2%.
5. [ ] Reescrever Pessoas até diff < 2%.
6. [ ] Lint, vitest, build e mutantes por tela.
7. [ ] Um commit por tela.

Recomendação: decidir 2 e 3 antes de codar. Sem fixture o número de Início e Pessoas não cai abaixo de ~50%.

Próximo passo: o dono decide fixture e escopo da moldura.
