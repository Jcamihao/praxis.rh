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

## Ausências — 2026-12-10

Porte de `dash/aus` da referência Dashboard no desktop e do kit Mobile no celular. Implementação por Codex GPT-6.2 Sol, esforço medium, no lugar do Haiku indisponível. Branch `feat/front-p1-telas`.

| Área | Antes | Depois no harness |
|---|---:|---:|
| Desktop, 1440 px | 16,28% | 5,11% |
| Celular, conteúdo de 370 px | 39,65% | 3,06% |

A linha de base do desktop veio do harness preexistente da worktree às 15h48. A do celular foi medida antes das alterações às 15h53. As medições finais usaram o build de produção, a data fixa de 03/12/2026 e as mesmas fixtures. PNGs e JSONs estão em `frontend/e2e/visual/saida`, sem versionamento. O harness integral mantém a ordem de cada fonte e conta pixels fora da altura de uma das imagens. No desktop, a leitura complementar na altura compartilhada (1.472 px após a moldura) ficou em 1,24%. O desktop medido sobrou 60 px no app, correspondentes à faixa de ação. No celular, a leitura complementar dos cartões em ordem de período coincidiu em 0,80% de diferença. Essa ordenação foi usada só na comparação.

- Hero, pedidos, calendário e saldos traduzidos com as medidas por viewport. O calendário mantém os períodos reais com rótulo completo para leitor de tela. Saldos usam as áreas retornadas pelo painel de Pessoas.
- O dono aprovou manter **Novo pedido** após as três seções. O botão do app não aparece em `dash/aus` da referência. A ação abre o diálogo Novo pedido.
- A API e o app mantêm os pedidos em ordem cronológica. O protótipo coloca Camila primeiro. O tipo `OUTRO` não identifica folga, então o app mostra **Outro** onde a fixture visual da referência mostra **Folga**.
- Carregamento, vazio, falha e ações de decidir, desfazer e abrir pedido foram preservados. O protótipo não define telas completas de erro/espera equivalentes para esta rota.

### Verificado

- Build de produção passou. O SCSS da tela produziu 6,04 kB, acima do aviso de 4 kB e abaixo do erro de 8 kB. A tela permaneceu lazy.
- Playwright visual 1/1 em desktop e 1/1 no celular. As medições integrais ficaram acima de 2%.
- Lint e `git diff --check` passaram. Vitest em 2026-12-10, por Codex GPT-6.2 Sol: tela 14/14, domínio 20/20 e calendário 1/1.

### NÃO verificado

- Comparação visual dos estados de carregamento, vazio, falha e decisão.

## Novo pedido — 2026-12-10

Porte de `r3/ausencia` da Rodada 3, incluindo folha no celular. O diálogo abre com o formulário real, pronto para buscar uma pessoa. A referência abre com Ana e datas de exemplo. O saldo é lido após selecionar a pessoa e as mensagens de falha usam a resposta do backend quando disponível.

| Projeto | Captura inicial | Captura final sem foco no campo |
|---|---:|---:|
| Desktop | 2,64% | 0,09% |
| Celular | 4,00% | 0,45% |

O harness `novo-pedido.visual.e2e.ts` preenche os dados da referência e mede a caixa de diálogo. Na captura inicial, o campo Fim retinha o indicador de foco. A captura final compara o estado de repouso do diálogo, com o foco do app removido só durante a captura. Os outros arquivos do harness que já tinham alterações foram preservados.

### Verificado

- Build, lint, Playwright visual 2/2 e Vitest do diálogo 7/7 em 2026-12-10, por Codex GPT-6.2 Sol, esforço medium.

### NÃO verificado

- Comparação visual dos estados de carregamento, busca vazia e falha.

### Revisão de Ausências e Novo pedido — 2026-12-10

- Codex GPT-6.2 Sol (medium), em substituição ao Sonnet indisponível. As datas passam para fora da barra do calendário quando o trilho estreita. Reabrir Novo pedido limpa e invalida o carregamento do saldo da seleção anterior.
- Os dois testes de regressão falharam antes das correções. Depois, Vitest da tela passou 16/16 em UTC. Lint e build de produção passaram. O build manteve os avisos de SCSS. O harness de Ausências passou 2/2 e manteve 5,11% no desktop e 3,06% no celular na medição integral.
- A integração real da implementação passou 4/4 no desktop. No celular, a integração apontou falha de contraste no menu P0. O teste segue registrando essa falha.

**NÃO verificado nesta revisão:** integração real após as correções, medição visual de Novo pedido após a correção do saldo, fusos São Paulo e Tóquio para a suíte da tela e rodada dedicada de mutantes.

- **Decisão do dono (2026-12-10):** manter a cor original do menu P0 mesmo com a falha de contraste apontada no teste móvel. A verificação permanece vermelha; não foi ocultada.
- Grafo AST atualizado por Codex, sem extração SQL por ausência de tree-sitter-sql.

## Admissões (lista) — 2026-12-10

Porte de `painel/lista` (`praxis.rh Admissão · Painel.dc.html`, `?tela=lista`) no desktop e no kit Mobile no celular. Branch `feat/front-p1-telas`.

| Projeto | Conteúdo | Pixels diferentes | Diferença |
|---|---|---:|---:|
| Desktop, 1440 px | 1440×1449 x 1440×1445 | 4.640 / 1.908.000 | 0,24% |
| Celular, 390 px | 390×2328 x 390×2312 | 3.623 / 864.240 | 0,42% |

- Cabeçalho, filtros (Abertas, Começam em até 7 dias, Com documento para conferir, Atrasadas), linha expansível com detalhe da admissão carregado sob demanda (`ObterAdmissaoUseCase`), indicadores e lista traduzidos com as medidas da referência. A tela passou a lazy (`loadComponent`) para caber no orçamento.
- Harness `admissoes.visual.e2e.ts` com fixture `fixtures/admissoes.ts` (painel + indicadores do protótipo) e API mockada no próprio teste.

### Verificado (2026-12-10)

- Build de produção passou (só os avisos de orçamento de SCSS já conhecidos). Suíte unitária completa: 615/615 em 111 arquivos via `ng test`.
- Playwright visual: admissões 1/1 desktop e 1/1 celular; novo-pedido 1/1 e 1/1 (reproduzindo as medições do relatório). Chromium exige `LD_LIBRARY_PATH` com `libasound.so.2` (pasta em `/home/caminhao/tmp-lumen/chromelibs`).
- Prettier aplicado em `apoio.ts`, `fixtures/prototipo.ts`, `topo.visual.e2e.ts` e no SCSS da lista.

### NÃO verificado

- e2e de integração real da nova lista (exige backend com Postgres). Estados de carregamento, vazio e erro da linha expandida vistos só em spec (jsdom).

## Rodada de telas P1 (visão geral, configurações, login, sem acesso, empresas, modelo, feriados, banco, jornada, lembretes) — 2026-12-11

Medição integral do harness visual (`e2e/visual`, uma rodada por tela, Chromium sem rede para fontes e ícones da referência). Conferido por Claude Sonnet 5.5.

| Tela | Desktop | Celular |
|---|---:|---:|
| Login | 0,80% | 25,41% |
| Sem acesso | 0,00% | 0,00% |
| Configurações | 16,71% | 28,23% |
| Empresas (lista) | 6,77% | 16,03% |
| Feriados | 0,21% | 20,46% |
| Banco de horas | 10,24% | 28,41% |
| Jornada | 1,03% | 25,69% |
| Lembretes | 7,92% | 13,74% |
| Visão geral de admissões | sem número | sem número |
| Modelo de documentos | sem número | sem número |

- Os testes de Empresas, Configurações, Banco e Lembretes (desktop) e de Login (celular) reprovaram o limite de 2% do próprio harness. As medições acima são as gravadas em `saida/medicao-*.json`.
- Visão geral e Modelo não geraram número: no Modelo o harness não acha o título "Documentos exigidos" na página da referência (o texto não bate com o DOM da referência); na Visão geral o app não renderiza o nome esperado da fila no harness. Ficam como pendência de ajuste do harness.

### Correções desta rodada

- Bug real: o Desfazer de Feriados passava o callback no argumento errado e recadastrava o feriado na hora da remoção, sem oferecer Desfazer no aviso. Corrigido em `tela-feriados.service.ts`.
- Specs desatualizados: Modelo (texto dos nomes agora vive em campos de entrada; o mock de salvar devolve a lista) e Visão geral ("2" e "exportadas nesta semana" estão em nós separados).
- ESLint limpo; Vitest dos 10 specs tocados verdes (um por vez); `ng build` sem erro.

### NÃO verificado

- Medição de Visão geral e Modelo. Integração real contra backend. Fusos São Paulo e Tóquio. Rodada de mutantes.

## Fechamento visual das telas P1 (porte literal) — 2026-12-11

Medição integral do harness visual (um projeto por vez, Chromium). Conferido por Claude Sonnet 5.5. "Antes" = rodada anterior deste relatório.

| Tela | Desktop antes | Desktop depois | Celular antes | Celular depois |
|---|---:|---:|---:|---:|
| Login | 0,80% | 0,42% | 25,41% | 25,89% (aberto) |
| Configurações | 16,71% | 0,09% | 28,23% | 0,19% |
| Empresas (lista) | 6,77% | 0,35% | 16,03% | 0,80% |
| Feriados | 0,21% | 0,02% | 20,46% | 0,17% |
| Banco de horas | 10,24% | 0,38% | 28,41% | 0,58% |
| Jornada | 1,03% | 0,59% | 25,69% | 0,90% |
| Lembretes | 7,92% | 0,63% | 13,74% | 0,85% |
| Visão geral de admissões | sem número | 0,46% | sem número | 1,25% |
| Modelo de documentos | sem número | 0,10% | sem número | 0,22% |

- Harness: Visão geral e Modelo não mediam porque a rota mockada (`**/admissoes/inicio`, `**/empresas/:id/modelo`) também capturava a navegação do app e devolvia JSON; agora o filtro é por caminho exato. O título do Modelo traz um ponto num nó filho (busca parcial). O celular da Visão geral usa o modo Celular com a mesma preparação das demais telas.
- Harness, corte do celular em Banco, Jornada e Feriados: o corte do topo da referência subtraía duas vezes a posição do aparelho; e a altura comparada incluía a barra inferior da referência. Lembretes: controles de revisão e barra inferior da referência agora ocultos.
- Causas reais no app: botões, campos e selects usavam a fonte padrão do navegador (agora `font-family: inherit` global, como na referência); ritmo vertical (`gap` dos `main` da referência) em Configurações e Banco; `line-height: normal` em Empresas, Modelo, Login e números das seções; resumo/número da seção; hero do Lembretes com 4 px a mais; primeiro item da lista de lembretes sem a borda transparente; campo de repetição em Configurações com `content-box`; borda do motivo no Banco; etiquetas de etapa esticadas e margem do cartão "exportadas" na Visão geral; título da Visão geral sem cor própria (ficava preto sobre preto).
- Celular: o kit `praxis.rh Mobile.dc.html` só tem Início, Pessoas, Ponto e Ausências. Nenhuma das telas deste lote existe nele. Usada a versão estreita (modo Celular) da própria tela da referência, a mesma do desktop.

### Dados sem backend (campo opcional no front, sem inventar dado)

- Banco de horas: "Lançado por X" do ajuste (`criadoPorNome?`). O backend só guarda `criadoPorId`.
- Lembretes: "Admissão de X" e "Criado por X" (`admissaoPessoaNome?`, `criadoPorNome?`). A fixture do harness fornece; a API ainda não.
- Tela da pessoa no ponto: empresa no subtítulo ("Executiva de contas · Ótica Visão Clara") e mês do hero ("em novembro" fixo da referência contra o mês do relógio no app).
- Visão geral: as frases da fila ("Nenhum documento enviado", "RG ilegível…") não saem das contagens; o app mostra "N pendentes · M documentos para conferir".
- Modelo: o app mostra "Carteira de trabalho (CTPS)" (rótulo do tipo) onde a referência mostra "Carteira de trabalho".

### NÃO verificado / aberto

- Login no celular (25,89% -> 1,78%): causa achada. Na referência o painel preto é content-box (min-height 320px mais o padding de 64px = 384 px), então a altura do aparelho se reparte em 391/403 px. O app usava border-box global (320 px com padding) e repartia 359/435. Corrigido com `box-sizing: content-box` no `.painel`. Desktop segue em 0,42%.
- Item 4 do brief: Nova admissão e Detalhe da admissão não têm harness visual; não foram medidas. Lista de admissões e Empresas/modelos já estão abaixo de 2%.
- Suíte unitária completa não foi rodada nesta rodada (só os specs de cada tela e dos componentes compartilhados tocados: chips-escolha, secao-editorial, linha-lembrete). Fusos, mutantes e integração real não rodados.
- A borda dos campos do Login segue mais escura que a da referência (decisão de contraste já registrada).

## Rodada front-p1-adm (2026-12-11, Haiku 5.5)

- Nova admissão (/admissoes/nova), commit 594ace9: porte da referência Painel (?tela=nova). Spec 6/6, eslint limpo, prettier limpo. Diferenças: Buscar e Criar pessoa ficam em blocos (lógica do app, sem toggle do protótipo); o link sai como texto único montado pelo app (sem campo de mensagem separado); "Criar outra admissão" limpa o formulário.
- Detalhe da admissão (/admissoes/:id), commit bb49639: porte da referência (?tela=detalhe) para faixa, resumo, estado, documentos e dados. Spec 12/12, eslint limpo, prettier limpo. Textos e ações do app mantidos (Exportar CSV, Aprovar, Gerar novo link etc.). Sem medição por pixel nesta rodada.
- Ícones novos em compartilhado/icone: copiar, olho (Lucide 0.460).
- ng build: passou (aviso de orçamento de SCSS já existente em tela-configuracoes).

---

# Relatório do front contra a referência: Folha (P2)

Data: 2026-12-10. Branch: feat/front-p2-folha (sem push). Brief: `.superpowers/sdd/front-p2/brief.md`.

## Entregue nesta rodada

- F1 Competências (`/folha`), F2 Competência do mês (`/folha/competencias/:id`), F3 Linhas com holerite em PDF (`/folha/competencias/:id/linhas`). Rotas sob o guard `exigeModulo('FOLHA')`.
- Porta `RepositorioFolha` com adaptador HTTP (`/folha/*` já existe no proxy e no servidor de e2e).
- Dinheiro em centavos no domínio; formato `R$ 1.234,56` só na apresentação.
- Lacuna do GET de linhas (sem nome/cargo): resolvida em `aplicacao/pessoas-da-folha.ts`, uma única classe, pela rota de Pessoas.
- F5 Folha da pessoa: aba "Folha" da ficha de Pessoa (`/pessoas/:id`). Mestre por vínculo (`GET/PUT /folha/mestres/:vinculoId`): CBO, sindicato, salário com vigência ("Registrar salário"), parâmetros, pensão, dados bancários, convenção, VT e benefício. Salvar troca a tela pelo mestre devolvido (recibo).
- F6 Convenções (`/folha/convencoes?empresaClienteId=`): vigentes, nova convenção (POST) e encerramento pela data fim (PUT, parâmetros mantidos). Cada escrita troca a linha pelo recibo. Erro de regra (422) mostra a frase do backend.
- F7 13º salário (`/folha/decimo-terceiro?empresaClienteId=&ano=`): progressão por pessoa (avos, valor, pendências, erro) e lançamento da 1ª e 2ª parcela por linha, com o recibo na tela. Parcela não toca competência.
- F8 Rescisão (`/folha/rescisao?empresaClienteId=`): simular sem gravar e gravar o cálculo (verbas, líquido, multa de 40% do FGTS informativa). Não desliga a pessoa: continua em Pessoas.
- F9 Custos (`/folha/custos?empresaClienteId=&ano=`): totais do ano (proventos, deduções, líquido) e encargos (FGTS 8%, CPP 20%, RAT; Simples mostra CPP e RAT zerados). Só leitura, não é guia de recolhimento.
- F10 Exportação (botão Exportar na competência fechada): JSON completo e CSV resumo por POST /folha/exportacao. Aviso de guarda no modal antes do download. Limite (429) mostra a espera.

## Não feito ou desabilitado (tela, elemento, motivo)

| Tela | Elemento | Motivo |
|---|---|---|
| F1 | Botão "Nova competência" do cabeçalho e modal | Não implementado nesta rodada. A criação é pela linha do mês. |
| F2 | Lista de pendências por pessoa (férias, faltas, afastamento) e "Confirmar" | Sem GET de consolidações no backend. Pendências aparecem só como bloqueio do cálculo (422). |
| F2 | Avisos da consolidação | Sem GET. O POST devolve `avisos`, mas não é lido após recarregar. |
| F2 | "Lançar adiantamento" | Backend suporta (POST adiantamentos). Não feito nesta rodada. |
| F2 | "Reabrir" (motivo 10 a 500) | Backend suporta. Não feito nesta rodada. |
| F2/F3 | "Exportar" | Tela F10, fora do escopo. |
| Todas | Ícones "download", "hand-coins", "calendar-range" | Não existem no conjunto `NomeIcone` do app. Botão sai sem ícone. |
| F4 Holerite | "CBO" e "FGTS do mês" | Sem campo no holerite do backend (CONTRATO-FOLHA 10-H). Não exibidos. |
| F6 | "Escolher arquivo" e "Texto da convenção" | Sem rota de upload nesta tela. Botão desabilitado. |
| F6 | Entrada no menu Folha | Não adicionado na moldura (fora do escopo). Acesso pela URL. |
| F5 | "Adicionar dependente" | Sem formulário de dependente nesta rodada. Botão desabilitado. Lista mostra só os ativos (CPF mascarado). |
| F7 | Pill "Lançada" depois de recarregar a tela | Sem GET de parcelas no backend. O estado vale só na sessão (recibo). Repetir dá 409 com a mensagem do backend. |
| F7 | Item "13º salário" no menu Folha | Moldura não é desta rodada. Acesso pela URL. |
| F8 | Tipo "Acordo" | Backend responde 422 (aguarda definição do contador). Botão desabilitado. |
| F9 | Seção "Por mês" (barras de proventos por competência) | Backend não devolve valor por mês. Seção não montada. |
| F10 | Limite de 3 downloads da referência | Não existe no contrato. O limite real é o 429 do backend. |

## Verificação

| Item | Resultado |
|---|---|
| Specs (vitest, um arquivo por vez) | 18 verdes: domínio 10, adaptador HTTP 4, casos de uso de linhas 1, serviço de F1 3 |
| Domínio em TZ=UTC, America/Sao_Paulo, Asia/Tokyo | 10/10 em cada |
| Mutantes no domínio (`dominio/folha.spec.ts`) | M1 sinal negativo removido: morto. M2 etapa FECHADA/CALCULADA trocada: morto. M3 fuso de São Paulo removido: morto. Sobreviventes: 0. |
| `ng build` | Ok (só avisos de orçamento de SCSS que já existiam em outras telas) |
| ESLint e Prettier nos arquivos da Folha | Limpos |
| `tsc` do app | Limpo |

## NÃO verificado

- Harness visual (`e2e/visual`): não rodado. Exige backend com Postgres e semente de folha. Sem ela o harness mede tela de erro, não igualdade. Percentuais de diferença: nenhum.
- e2e Playwright das telas F1 a F3: não rodado (mesmo motivo).
- Specs de tela F2 e F3 (serviços e componentes): não escritos. Essas telas têm só build e lint.
- Mutantes na camada de aplicação e HTTP: não feitos.

## Dúvidas de produto (decidi pelo brief, confirmar)

- Trailer do commit: o brief pede Claude Sonnet 5.5. Usei Claude Haiku 5.5, que é o agente que executou.
- Sinal de "Líquido negativo" na F2 vem da leitura das linhas (pré-checagem). O backend também bloqueia o fechamento com 422.

---

# Relatório: front do candidato x referência (praxis.rh Admissão · Candidato)

Uma linha por tela. Fonte: `frontend/design/referencia-2026-12-10/praxis.rh Admissão · Candidato.dc.html`.

| Tela | Situação | Pendências |
|---|---|---|
| 01 Link inválido | Portada: recuo do corpo centrado igual ao da referência (32/28/80). | Título é h1 (a referência usa h2); visual igual. |
| 02 Abertura | Portada: carregando com três pontos só em CSS (sem relógio) e erro com sinal cortado em `prax-tela-estado`. Texto do erro de abertura trocado pelo da referência. | Erro usa h2 de 34 px (`tela-estado`), a referência usa 32 px. |
| 03 Topo | Portada o topo: margens laterais de 24 px, iguais às do corpo da referência. Etapas e variações de prazo não portadas: são explicação do canvas, sem estado no app linear. | Decisão sua: quer o bloco de etapas? Hoje não existe estado para ele. |
| 04 Dados | Portada: campos bloqueados enquanto salva (readonly, fundo cinza) e texto de data futura da referência. Não portados: estado "Salvo" e banner "Fechada", porque o app segue direto para documentos ao salvar e vai para a tela 06 no 409 (fluxo linear). | Decisão sua: manter o fluxo linear? |
| 05 Documentos | Portada: "Enviar" abre Câmera, Galeria e Arquivos (campo real dentro de cada rótulo, com foco visível), ícones câmera/imagem/arquivo e cartão com contorno quando aberto. | Não portados: nome do arquivo e barra de progresso (a API não devolve nome nem progresso); só o texto "Enviando…". |
| 06 Fechada | Portada: sem faixa preta e conteúdo centrado com o recuo da referência (antes a faixa aparecia quando a admissão já estava carregada). | Nenhuma; texto e ícone já batiam. |
| 07 Confirmação | Portada: resumo dos obrigatórios com situação real da API, texto da referência e botão "Ver meus documentos" desativado (sem rota de volta no fluxo linear). | Título em 34 px (`tela-estado`), a referência usa 36 px. |
