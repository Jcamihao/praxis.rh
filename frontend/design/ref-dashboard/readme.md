# Praxis Design System

Sistema visual da **Praxis** e dos produtos que levam a marca (praxis.rh, praxis.notta, praxis.psi…). A Praxis cria "soluções simples que resolvem bem um trabalho só". Slogan: **Simples. Prático. Pronto.**

## Fontes usadas
- `uploads/brand.pdf`: Manual de marca Praxis v2 · 2026 (essência, tom de voz, logo, usos incorretos, paleta, tipografia, elementos gráficos, fotografia, papelaria, redes, site, produtos).
- `uploads/Praxis · Direções de identidade.pdf`: mesmo manual, versão anterior.
- Telas aprovadas neste projeto, que são a referência de produto:
  - `praxis.rh Dashboard.dc.html`: painel de RH desktop (Início, Pessoas, Ponto, Ausências).
  - `praxis.rh Mobile.dc.html`: o mesmo painel no celular.
  - `praxis.rh Admissão · Painel.dc.html`: módulo de admissão (Login, Admissões, Nova, Detalhe, Empresas, Modelo).
  - `praxis.rh Admissão · Candidato.dc.html`: área do candidato (7 telas em celular).
  - `praxis.rh Admissão · Rodada 2.dc.html`: Início do módulo, lembretes, estados 429/403 e navegação.
  - `praxis.rh Admissão · Guia.dc.html`: guia de componentes e mapa de textos.
- O projeto praxis.psi foi citado como referência, mas não estava anexado. Nada dele foi lido.

## Produtos
- **praxis.rh**: RH para escritórios de contabilidade. Painel desktop para o analista (admissão, pessoas, ponto, ausências) e área do candidato, que abre por link no celular sem login.
- **praxis.notta**: prontuário com IA para psicólogos. Aparece só no manual.

---

## CONTENT FUNDAMENTALS

A Praxis fala como alguém que entende muito de tecnologia e sabe explicar sem complicar: **próxima, técnica, confiante e leve**.

- **Pessoa.** "Você" para o usuário e "a gente" para a Praxis. Nunca "nós" formal nem "o usuário".
- **Frases.** Curtas, afirmativas e terminadas em ponto, inclusive em botões de estado e mensagens ("Tudo revisado.", "Link copiado."). Botões de ação ficam sem ponto ("Nova admissão", "Exportar CSV").
- **Caixa.** Só a primeira letra maiúscula em títulos, botões e rótulos ("Nova admissão", nunca "Nova Admissão"). Nada em CAIXA ALTA, nem no logo.
- **Títulos curtos ganham o ponto azul:** "Pessoas.", "Pedidos.", "Hoje.".
- **Sem superlativos nem promessas:** nada de "incrível", "poderoso", "disruptivo" ou "IA de ponta". A frase diz o que acontece: "A IA lê o caso e monta o resumo. Você revisa e decide."
- **Erros** dizem o que houve e o que fazer, sem culpar e sem repetir o valor digitado: "CPF inválido. Confira os números.", "Não foi possível carregar a lista." + "Tentar de novo".
- **Estados vazios** convidam à próxima ação: "Nenhuma admissão ainda. Crie a primeira."
- **Carregando:** o botão usa gerúndio com reticências ("Entrando…", "Salvando…", "Criando…").
- **Humor leve** só onde cabe ("Planilha com 40 abas? Um botão."), nunca às custas do problema do cliente.
- **Sem emoji.**
- **Datas e números:** dd/mm/aaaa, 09:00, números tabulares. Prazos em linguagem natural: "daqui a 4 dias", "atrasada há 2 dias", "Início em 14 dias.".
- **Candidato:** linguagem ainda mais simples, sem termos do RH. Nunca aparece a palavra "aprovado"; os estados são Falta, Enviado e Ilegível.
- Textos jurídicos ou indefinidos levam a marca **[REVISAR]** no próprio frame.

## VISUAL FOUNDATIONS

- **Cor.**
  - Proporção 60 / 30 / 10: preto `#0B0B0C`, branco e azul céu `#38B6FF`.
  - Apoio: cinza claro `#F4F4F2` (página) e cinza `#55555A` (texto secundário).
  - O azul é o ponto: aparece pouco e só em gráficos, botões, pontos e títulos grandes. Nunca em texto corrido sobre branco (2,05:1) e nunca como único portador de informação.
  - Texto sobre botão azul é sempre preto.
- **Pastéis** (vindos do praxis.psi): rosa `#F7CDEA`, amarelo `#F4D56A`, azul `#C3D2F0`, lavanda `#A9BFEA`, areia `#EDD47A` e oliva `#AEBB7F`. Aparecem só em etiquetas (`Tag`), avisos de erro e sucesso e avatares, sempre com texto preto. Nunca em botão, ação ou texto, e nunca como único portador de informação. O avatar tira a cor do nome, então a mesma pessoa tem sempre a mesma cor.
- **Tipografia.**
  - Red Hat Display (900 Black, 700 Bold) para marca, títulos e números; Red Hat Text (400, 500, 700) para interface.
  - Tracking negativo nos títulos (−4,5% a −5%). Números tabulares.
  - Escala do manual: 96 / 56 / 28 / 18 / 14. Escala de produto: hero de 44 a 76, seção 36, número 40 a 56, linha 24, cartão 20, UI de 14 a 17.
- **Estrutura de página.**
  - Topo preto de largura total com logo, navegação em pílula, sino e avatar.
  - Logo abaixo, no mesmo preto, o **hero** com título grande e ponto, subtítulo cinza, ações à direita e, embaixo, estatísticas ou filtros.
  - Corpo em `#F4F4F2` com **seções editoriais numeradas** (01, 02, 03): título em coluna de 220 px à esquerda, conteúdo à direita, divisória `#DEDEDA`.
  - Container de 1360 px com 32 px de margem. No celular, coluna única com 20 px de margem e barra inferior de 4 abas.
- **Fundos.** Só cor chapada: preto, branco e cinza claro. Sem gradientes, texturas ou imagens de fundo. A grade de pontos do manual é para peças de marca, não para o produto.
- **Cartões.** Brancos, raio de 20 px, **sem sombra e sem borda**. Hover e seleção usam contorno interno preto (1,5 px no hover, 2 px selecionado). Sobre o corpo claro também se usa um cartão preto de destaque.
- **Raios.** 6 (esqueleto), 12 (campos), 16 (avisos e menus), 20 (cartões), 24 (diálogos), pílula 999 (botões, chips, filtros, busca).
- **Sombras.** Só em elementos flutuantes: menu (`0 16px 40px rgba(0,0,0,.22)`) e toast (`0 8px 24px rgba(0,0,0,.18)`). Fundo de diálogo `rgba(11,11,12,.5)`. Sem desfoque.
- **Bordas.** Divisória 1 px `#DEDEDA` (`#2A2A2D` sobre preto). Campo 1,5 px `#D6D6D2`. Botão secundário 1 px `#C9C9C5`. Erro e seleção 2 px preto.
- **Status pela forma do ponto** (9 px), sempre com texto: contorno, tracejado, azul, preto, quadrado, quadrado vazado, anel, traço e cinza (ver `guidelines/status-shapes.html`).
- **Hover.**
  - Botão secundário: a borda escurece para preto.
  - Linha de lista: fundo `#FAFAF8`.
  - Texto sobre preto: o cinza vira branco.
  - Frases do hero: viram azuis.
- **Clique.** Sem encolher nem escurecer. O estado muda (Aceito, Lembrado) e um toast confirma.
- **Foco.** Anel de 3 px preto sobre claro, branco sobre escuro.
- **Animação.** Quase nenhuma: transições de 150 a 200 ms com ease (interruptor, "+" que gira 45°, barra de progresso). Sem saltos e sem parallax. O spinner só aparece dentro de botões.
- **Transparência.** Só no fundo de diálogo e em botões desabilitados (opacidade 0,4 a 0,5).
- **Fotografia** (manual, não usada no produto até agora): gente real, luz natural, contraste alto, cor sóbria. Sem robôs, hologramas ou neon.
- **Acessibilidade.** Contraste AA, alvos de 44 px no celular, rótulo sempre visível acima do campo e status nunca só por cor.

## ICONOGRAPHY

- **Lucide**, traço 2 com pontas arredondadas, como pede o manual ("ícones de traço uniforme e pontas arredondadas, como a família Lucide").
- No sistema vem do CDN `lucide-static@0.460.0`, renderizado como máscara CSS pelo componente `Icon`, que herda `currentColor`. Nenhum SVG da marca foi fornecido, então não há sprite local.
- Tamanhos: 16 px em linha, 17 a 18 px em botões, 20 a 22 px em abas e sino.
- Ícone sempre acompanha texto, exceto em botões redondos, que levam `aria-label`.
- **Sem emoji e sem caracteres unicode como ícone.** O ponto da marca é um círculo desenhado, nunca o caractere ".".
- **Logo:** não foi entregue arquivo de logo. O logotipo é texto em Red Hat Display 900 com círculo azul (componente `Logo`), exatamente como o manual especifica. Troque por SVG oficial quando houver.

## Fontes tipográficas
Red Hat Display e Red Hat Text são gratuitas e carregadas do Google Fonts (`tokens/fonts.css`). Não foram entregues arquivos locais; se a marca tiver os .woff2, eles substituem o import.

---

## Index
- `styles.css`: ponto de entrada (só @import). Tokens em `tokens/`: `colors.css`, `typography.css`, `spacing.css`, `effects.css`, `fonts.css`, `base.css`.
- `guidelines/`: 17 cartões de fundamentos (cores, tipo, espaço, raios, elevação, logo, ponto, status, ícones, voz).
- `components/`:
  - **brand:** Logo, DotTitle, Icon
  - **actions:** Button, IconButton
  - **forms:** TextField, Select, SearchField, Checkbox, Switch, ChoiceChips, WeekdayPicker, DurationField
  - **feedback:** StatusPill (+ StatusDot), Tag, Notice, Toast, Skeleton, EmptyState
  - **navigation:** TopBar, NavPill, FilterTabs, BottomTabs
  - **layout:** Hero, StatRow, EditorialSection, Card
  - **overlays:** Dialog, Menu
  - **data:** Avatar, ExpandableRow, DetailGrid, BarRow, ReminderRow, PunchDayRow
- `ui_kits/painel/`: praxis.rh desktop (Início, Pessoas, Admissões, Detalhe).
- `ui_kits/candidato/`: praxis.rh área do candidato no celular (Dados, Documentos, Confirmação).
- `SKILL.md`: uso como Agent Skill.

### Intentional additions
- **Icon:** envolve o Lucide via CDN para que todos os componentes usem os mesmos ícones.
- **DotTitle:** o título com ponto azul se repete em todas as telas.
