# Relatório front-p1: telas Início e Pessoas (referência x app)

Atualizado: 2026-12-10 (rodada 4, Sonnet 5.5). Branch: feat/front-p1-telas. Não houve push.

## Estado (diferença de pixels do conteúdo, abaixo da moldura; meta < 2%)
| Tela | Projeto | Antes | Agora |
|---|---|---|---|
| Início | desktop | 11,22% | 0,14% |
| Início | celular (kit Mobile) | 43,10% | 0,24% |
| Pessoas | desktop | 7,21% | 0,09% |
| Pessoas | celular (kit Mobile) | 24,63% | 0,25% |

Medição: harness `frontend/e2e/visual`, dados da fixture `fixtures/prototipo.ts`, data fixa 03/12/2026. Celular: `celular.visual.e2e.ts` recorta só o conteúdo rolável do celular do kit "praxis.rh Mobile.dc.html" (tela de 370 px, sem moldura de aparelho e sem barra de status) e compara com o app em 370 px, sem a barra inferior. O vão sob o conteúdo (espaço da barra inferior) fica fora da conta.

## Feito
- Início: line-height normal (o corpo do app usa 1.5; a referência não), margens de 40 px do desktop, rótulo "09:00" e linha tracejada da timeline (domínio `linha-do-tempo.ts`, com teste), textos de Chegadas e Pedidos, botões sem altura mínima no desktop, cartões de Pedidos no celular, botão Ajustar em Pendências no celular, hero do celular (frases de 36 px), data sem ponto final no celular.
- Avatar: cor pelo mesmo hash do protótipo (`cor-avatar.ts`, teste novo com os valores da referência).
- Pessoas: etiquetas de situação em pastel como no protótipo (Ausente tracejada), margens de 40 px, 24 px entre áreas, largura da busca, contadores dos filtros sem tabular-nums, celular com título de 52 px, busca em largura total, filtros de 17 px, nome de 20 px.
- Harness: `apoio.ts` (mock de API e utilidades comuns), `celular.visual.e2e.ts` (kit Mobile), `comparacao.ts` aceita limite de altura.

## Divergências conscientes (dado real ou decisão do dono)
- Início, período que cruza o ano: o app mostra o ano dos dois lados ("22/12/2026 – 02/01/2027"). A fixture termina o pedido de Ana em 31/12 para a linha não quebrar; no app real a linha fica mais larga.
- Início, Ponto/Pendências: "em dd/mm" no fim da descrição (o protótipo omite). Dado real mantido.
- Início, tipo de ausência no desktop: o app mostra "Atestado"; o protótipo do desktop mostra "Atestado médico" (o do celular mostra "Atestado"). Rótulo compartilhado, não alterado.
- Início, ordem dos pedidos: o app ordena por início (ordem da API). O protótipo lista Camila (05/01) primeiro; a fixture usa janeiro de 2026 para ela abrir a lista.
- Pessoas, ordem das áreas: o app mostra a ordem do backend; o protótipo ordena por nome. A fixture entrega as áreas em ordem alfabética.
- Pessoas, busca: o protótipo promete "Nome, cargo ou ID"; o app busca por nome ou cargo (o id da pessoa não é um código legível). Placeholder mantido como "Nome ou cargo".
- Pessoas no celular: o botão "Adicionar pessoa" fica oculto (o kit Mobile não tem); a tela segue acessível por /pessoas/nova. Decisão de produto a confirmar.
- Início no celular: as frases do hero ficam com altura de linha de 39,6 px, menor que o alvo de toque de 44 px (idêntico ao kit).
- Ajustar (Pendências, celular): link para /ponto/:vinculoId, onde já existe o ajuste de batidas. No protótipo o ajuste é local e imediato.

## Lacunas de back
- Nenhuma nova nesta rodada.

## Verificado
- Harness (tabela acima), servidor de produção local, Chromium com LD_LIBRARY_PATH.
- Lint (`eslint src/**/*.ts`): sem erros.
- ng test, um arquivo por vez: cor-avatar (4), linha-do-tempo (9), tela-inicio (18), tela-pessoas (7), linha-pessoa (4), avatar (2): passaram.
- ng build: passou (avisos de orçamento de SCSS já existentes: moldura, configuracoes, ponto, ausencias).

## NÃO verificado
- Mutantes: não feitos.
- Fusos (UTC, America/Sao_Paulo, Asia/Tokyo): não rodados.
- Estados carregando, vazio, erro e linha expandida de Pessoas/Início: sem medição pelo harness.
- Specs das demais telas que usam o avatar (cor mudou): só avatar.spec e cor-avatar.spec rodados; suíte completa não rodada.
- Ponto e Ausências no celular: o harness tem os casos, mas essas telas não foram alteradas.
- Medição com Chromium sem as fontes de CDN: a referência pode cair em fonte local.

## Commits
Ver `git log` do branch: harness do celular (da0120b), início (9fe49f7), pessoas (2d9d3dc). Os dois primeiros têm "\n\n" literal na mensagem (erro de escape; sem amend por regra).

## Lista
1. [x] Harness do celular (kit Mobile).
2. [x] Início desktop e celular.
3. [x] Pessoas desktop e celular.
4. [ ] Nova pessoa (r3/nova) e Pessoa (r3/pessoa): não iniciadas.
5. [ ] Demais telas do brief (Admissões, Ponto, Ausências, Configurações, Login, etc.).

Recomendação: seguir com Nova pessoa e Pessoa, depois Ponto e Ausências (já há casos de celular no harness).

Próximo passo: Nova pessoa (r3/nova), desktop e celular.
