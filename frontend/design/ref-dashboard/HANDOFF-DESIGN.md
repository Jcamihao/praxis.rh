# Handoff: praxis.rh — Dashboard de RH (desktop + mobile)

## Overview
praxis.rh é um produto da Praxis: sistema de RH para empresas. Este pacote traz as versões aprovadas das quatro telas principais em desktop e mobile:

1. **Início**: resumo do dia (presença, atrasos, ausências, pedidos), chegadas, pedidos de ausência e ponto pendente.
2. **Pessoas**: lista da equipe agrupada por área, com busca, filtros por status e detalhes expansíveis.
3. **Ponto**: pendências de registro, registros de hoje e banco de horas.
4. **Ausências**: pedidos para aprovar, calendário de ausências (dez–jan) e saldos de férias.

A direção aprovada é a **"C · Editorial"**. Ela tem um topo preto com título grande e ponto azul. O corpo é claro e dividido em seções numeradas (01, 02, 03), cada uma com o título à esquerda e o conteúdo à direita.

## About the Design Files
Os arquivos deste pacote são **referências de design feitas em HTML**: protótipos que mostram aparência e comportamento. Eles **não são código de produção** para copiar diretamente. A tarefa é **recriar essas telas no ambiente do codebase** (React, Vue, SwiftUI etc.) com os padrões e bibliotecas que ele já usa. Se ainda não houver um ambiente, escolha o framework mais adequado (sugestão: React + TypeScript).

Para abrir os protótipos, abra os `.dc.html` no navegador com `support.js` na mesma pasta. São interativos: os botões, filtros e a navegação funcionam com dados fictícios.

## Fidelity
**High-fidelity.** Cores, tipografia, espaçamentos, raios e interações são finais. Recrie pixel a pixel usando o sistema do codebase. As regras de marca estão em `referencia/manual-de-marca-praxis.pdf`.

---

## Design Tokens

### Cores
| Token | Hex | Uso |
|---|---|---|
| preto | `#0B0B0C` | Topo/hero, texto principal, botões/chips ativos, status "Presente", barras aprovadas |
| branco | `#FFFFFF` | Cartões, texto sobre preto |
| azul-ceu | `#38B6FF` | O ponto da marca, CTA primário (Aceitar, Ajustar, Adicionar), status "Atrasado", saldo negativo, linha "hoje", sublinhado de filtro ativo, notificação |
| cinza-claro | `#F4F4F2` | Fundo da página, pills de status |
| cinza | `#55555A` | Texto secundário sobre claro |
| apoio-1 | `#EDEDEA` | Fundo de avatar, divisórias em cartões |
| apoio-2 | `#DEDEDA` | Divisórias entre seções/linhas no corpo editorial |
| apoio-3 | `#C9C9C5` / `#D6D6D2` | Borda de botão secundário |
| apoio-4 | `#B4B4B8` | Status "Em férias", "Recusado" |
| escuro-1 | `#1A1A1C` | Superfícies sobre preto (nav, busca, sino) |
| escuro-2 | `#2A2A2D` | Divisórias sobre preto |
| texto-sobre-preto | `#C9C9CC` (secundário), `#A0A0A5` (terciário), `#8A8A8F` (filtro inativo), `#6E6E73` (complemento das frases do hero) |

Proporção da marca: preto 60%, branco 30%, azul 10%. **Nunca** use azul em texto corrido sobre branco. Ele entra só em elementos gráficos, botões e títulos grandes. Texto sobre botão azul é sempre preto `#0B0B0C`.

### Tipografia
- **Red Hat Display**: títulos e números. Pesos 900 (Black) e 700 (Bold).
- **Red Hat Text**: interface e leitura. Pesos 400, 500 e 700.
- Google Fonts: `family=Red+Hat+Display:wght@700;900&family=Red+Hat+Text:wght@400;500;700`

| Estilo | Fonte | Tamanho / line-height / tracking |
|---|---|---|
| Título de página (hero) | Display 900 | `clamp(44px, 5.6vw, 76px)` / 0.92 / −0.05em |
| Frases do hero (Início) | Display 900 | `clamp(30px, 3.8vw, 52px)` / 1.1 / −0.05em |
| Saudação (Início) | Display 700 | 24px, azul `#38B6FF` |
| Número de estatística (hero) | Display 900 | 40px / 1 / −0.045em |
| Título de seção ("Pedidos.") | Display 900 | 36px / 1 / −0.045em |
| Data grande no pedido | Display 900 | 30px / 1 / −0.04em |
| Nome em lista editorial | Display 700 | 24px / 1.1 / −0.03em |
| Número em cartão (saldos) | Display 900 | 48px / 0.9 / −0.05em |
| Corpo | Text 400–500 | 14–16px |
| Legenda / cabeçalho de tabela | Text 500 | 12–13px, `#55555A` |

Números tabulares (`font-variant-numeric: tabular-nums`) em horários, horas e IDs.

### Ponto final azul
Títulos curtos terminam com um ponto azul: `Pessoas.`, `Pedidos.`, `Hoje.`. O ponto é texto colorido `#38B6FF`.

### Logo (lockup de produto)
`praxis.rh`: Red Hat Display 900, minúsculas, tracking −0.045em. O separador é um **círculo** azul de 0.22em, alinhado à linha de base, com margem de 0.05em dos dois lados. Não há ponto final depois de "rh". No desktop tem 34px, no mobile 28px. Sobre o topo preto, as letras são brancas.

### Espaçamento, raios, sombras
- Container desktop: `max-width: 1360px`, padding lateral 32px.
- Seções editoriais: `display:flex; flex-wrap:wrap; gap:16px 48px`. A coluna de título é fixa em 220px e o conteúdo é `flex: 1 1 520px`. Padding de 16px em cima e 36px embaixo, com divisória `1px #DEDEDA` entre seções.
- Raios: cartões 20px, botões e pills 999px, barras do calendário 6px (5px no mobile).
- Sombra só no hover de cartão: `inset 0 0 0 1.5px #0B0B0C`. Toast: `0 8px 24px rgba(0,0,0,.18)`.
- Botões: primário com fundo azul e texto preto 700. Secundário transparente com borda `1px #C9C9C5`, que fica `#0B0B0C` no hover. Altura de 40–46px no desktop e 44px mínimo no mobile.
- Ícones: Lucide, com traço 2 e pontas arredondadas, em 16–22px.

---

## Screens / Views (desktop)

### Topo (todas as telas)
Faixa preta de largura total. A linha de cabeçalho tem padding 18px 32px:
- Logo `praxis.rh` à esquerda; clicar nele leva ao Início.
- Navegação central em pílula: fundo `#1A1A1C`, padding 4px, itens com padding 9px 16px e texto 14/500. Os itens são Início, Pessoas, Ponto e Ausências, cada um com ícone Lucide 16px (home, users, clock, calendar). O item ativo tem fundo branco e texto preto; os inativos ficam em `#A0A0A5`, brancos no hover.
- À direita, o sino num círculo de 48px (`#1A1A1C`), com bolinha azul de 9px indicando notificação. Depois o avatar de 48px (fundo branco, iniciais "MS" em Display 900 18px), o nome "Marina Santos" (16/700) e o cargo "Pessoas e cultura" (14, `#A0A0A5`).

Cada tela continua o preto com o seu próprio hero.

### 1. Início
**Hero (preto)**, padding 32px 32px 40px:
- Linha superior em flex com space-between: à esquerda "Bom dia, Marina." (Display 700 24px, azul) seguido de "Quinta, 3 de dezembro." (15/500, `#A0A0A5`); à direita "4 para revisar".
- Quatro frases, uma por linha. O número fica em branco e o complemento em `#6E6E73`: "12 de 16 na empresa.", "3 atrasos.", "2 ausentes.", "4 pedidos para você.". No hover a frase fica azul. As três primeiras levam a Pessoas já filtrada; a última leva a Ausências.

**Corpo**, com as seções editoriais:
- **01 Chegadas.** — subtítulo "Cada ponto é uma entrada. Azul chegou depois das 09:00." É uma linha do tempo horizontal de 07:45 a 10:00, com altura de 170px e eixo de 2px preto. Cada entrada é um avatar de 30px: preto com iniciais brancas, ou azul com iniciais pretas se a pessoa se atrasou. Avatares próximos (menos de 7% de distância) se distribuem em três faixas verticais (topo 64, 18 e 110px). Uma linha tracejada marca 09:00, com o rótulo embaixo, e a escala aparece abaixo (07:45, 08:30, 09:15, 10:00). Clicar num avatar abre Pessoas com a pessoa expandida.
- **02 Pedidos.** — linhas em flex-wrap: data grande (`05/01 – 16/01`) com "tipo · N dias" embaixo, depois nome (16/700) e motivo, e por fim os botões Recusar e Aceitar alinhados à direita.
- **03 Ponto.** — "Registros que ficaram faltando.". Grid de cartões brancos (minmax 220px), cada um com avatar, nome, descrição e o botão "Lembrar", que vira "Lembrado".

### 2. Pessoas
**Hero (preto)**: título "Pessoas." e o texto "16 pessoas em 5 áreas. Toque num nome para ver os detalhes.". À direita, a busca (pílula `#1A1A1C`, 46px de altura, texto branco, placeholder "Nome, cargo ou ID") e o botão "+ Adicionar pessoa" em azul. Abaixo, uma divisória `#2A2A2D` e os filtros em texto (Display 700 20px): Todos 16, Na empresa 12, Atrasados 3, Ausentes 2, Em férias 2. O filtro ativo fica branco com uma barra azul de 3px no topo; os inativos ficam em `#8A8A8F`.

**Corpo**: uma seção por área (Comercial, Engenharia, Operações, Pessoas, Produto), numeradas 01, 02… O resumo de cada área segue o formato "4 pessoas · 3 na empresa". Cada linha tem:
- Nome (Display 700 24px) com o cargo embaixo.
- Entrada (70px).
- Status com bolinha (120px).
- Botão "+" de 32px. Ao expandir, gira 45° e fica preto.

Ao expandir, aparecem quatro colunas: Na empresa desde, Gestor, Saldo de férias e Banco de horas. Se nada bate com os filtros, a tela mostra "Ninguém por aqui." e o botão "Limpar filtros".

Bolinhas de status (9px):
- Presente: preenchida de preto.
- Atrasado: preenchida de azul.
- Ausente: só o contorno, de 1.5px em `#55555A`.
- Em férias: preenchida de `#B4B4B8`.

### 3. Ponto
**Hero**: título "Ponto.", subtítulo "Quinta, 3 de dezembro · atualizado às 15:20" e a linha de estatísticas: 12 entradas hoje, 3 atrasos (número em azul), 3 pendências e +52h banco da equipe.

**Corpo**:
- **01 Pendências.** — linhas com avatar de 40px, nome (Display 700 22px), descrição e os botões Lembrar e Ajustar. Depois de ajustar, a linha mostra "• Ajustado" e "Desfazer".
- **02 Hoje.** — tabela com as colunas Pessoa (bolinha), Entrada, Intervalo, Retorno e Horas hoje (Display 700 17px, à direita). O horário de entrada de quem se atrasou aparece em 700.
- **03 Banco de horas.** — barras divergentes a partir de uma linha central preta. O saldo positivo vai para a direita em preto; o negativo vai para a esquerda em azul. A largura é proporcional ao maior valor absoluto, e o valor aparece à direita.

### 4. Ausências
**Hero**: título "Ausências.", subtítulo "Pedidos, férias e atestados de dezembro e janeiro." e as estatísticas: 4 pedidos para você (azul), 2 em férias agora, 1 com atestado.

**Corpo**:
- **01 Pedidos.** — igual à seção do Início, com o mesmo estado.
- **02 Calendário.** — gantt de 49 dias, de 01/12 a 18/01, com coluna de nome de 180px. Ausência aprovada aparece como barra preta com texto branco; pedido pendente como barra branca com borda azul de 2px. A linha "hoje" é azul, com 1.5px. Em barras com menos de 7 dias, a data fica fora, à direita. Pedidos recusados somem do calendário. Os rótulos do topo são 1 dez, 7, 14, 21, 28, 1 jan, 11.
- **03 Saldos.** — "Quem tem mais dias de férias para tirar.". Os 4 maiores saldos em cartões brancos, com o número grande e "dias"; clicar abre a pessoa em Pessoas.

### Toast
Pílula preta fixa no rodapé central, a 88px da base, com bolinha azul e texto branco 14px. Some depois de 2.4s. Exemplos: "Camila vai receber o aviso.", "Lembrete enviado para Otávio.", "Registro ajustado.", "Essa tela ainda não está no protótipo."

---

## Screens (mobile, 390 × 844)
As mesmas quatro telas e a mesma direção, numa coluna única com padding de 20px.
- **Topo preto**: status bar, logo de 28px, sino e avatar de 44px, depois o hero da tela.
- **Início**: "Bom dia, Marina." e a data; as quatro frases em Display 900 36px. Seções: 01 Pedidos (cartões com botões Recusar/Aceitar lado a lado, 44px de altura), 02 Chegadas (linha do tempo vertical com as 6 primeiras e o botão "Ver as 12 entradas", que leva ao Ponto) e 03 Pendências.
- **Pessoas**: título de 52px, busca e filtros com rolagem horizontal. Cada linha mostra nome, status e entrada; ao expandir, os detalhes aparecem em 2 colunas.
- **Ponto**: estatísticas em grid 2×2. Seções 01 Pendências, 02 Hoje (Pessoa, Entrada, Horas) e 03 Banco de horas (nomes abreviados, como "Bruno C.").
- **Ausências**: estatísticas em 3 colunas. Seções 01 Pedidos, 02 Calendário (nome acima da barra; o rótulo fica à direita da barra ou, perto do fim do período, à esquerda) e 03 Saldos em 2×2.
- **Barra inferior**: fundo branco, 4 abas (ícone 22px + rótulo 11/700). A aba ativa fica preta com bolinha azul de 5px embaixo; as inativas, em `#8A8A8F`. Áreas de toque de no mínimo 44px.

---

## Interactions & Behavior
- **Navegação**: pelo topo no desktop e pela barra inferior no mobile. Trocar de tela recolhe as linhas expandidas e volta a rolagem para o topo.
- **Pedidos**: Aceitar ou Recusar muda o pedido para "• Aceito" (bolinha azul) ou "• Recusado" (bolinha cinza), com "Desfazer". Isso atualiza as contagens do hero e o calendário: o pedido aceito vira barra preta e o recusado é removido.
- **Ponto pendente**: "Lembrar" envia o lembrete, mostra um toast e o botão vira "Lembrado". "Ajustar" marca o registro como resolvido e atualiza a contagem de pendências.
- **Pessoas**: a busca filtra por nome, cargo ou ID, sem diferenciar maiúsculas. Os filtros são exclusivos; "Na empresa" junta presentes e atrasados. As áreas que ficam vazias somem. Clicar numa linha expande ou recolhe, e só uma fica aberta por vez.
- **Atalhos**: números e frases do hero levam à tela filtrada; avatares da linha do tempo e cartões de saldo levam à pessoa expandida.
- **Hover**: cartões ganham contorno preto de 1.5px; frases do hero ficam azuis; botões secundários ganham borda preta.
- **Transições**: o ícone "+" gira em `transform .2s`. Não há outras animações.
- **Responsivo (desktop)**: as seções quebram para uma coluna abaixo de ~800px, e as tabelas encolhem com `minmax(0,1fr)`.

## State Management
- `screen`: `home | people | ponto | aus`
- `decisions`: `{ [requestId]: 'ok' | 'no' | null }`
- `reminded`: `{ [personId]: boolean }`
- `fixed`: `{ [personId]: boolean }` (ponto ajustado)
- `query`: string; `filter`: `todos | dentro | atrasado | ausente | ferias`
- `open`: o personId da linha expandida, ou null
- `toast`: string, com timeout de 2.4s

Dados necessários da API:
- **Pessoas**: id, nome, área, cargo, status do dia, horário de entrada, data de admissão, gestor, saldo de férias, banco de horas.
- **Pedidos de ausência**: id, pessoa, tipo, período, dias, motivo, status.
- **Ausências aprovadas**: pessoa, tipo, de, até.
- **Pendências de ponto**: pessoa, descrição.
- **Registros de ponto do dia**: entrada, intervalo, retorno.

Os valores nos protótipos são fictícios. As regras de cálculo usadas foram:
- Atraso = entrada − 09:00.
- Horas hoje = agora − entrada − intervalo.

## Tom de voz (copy)
Segue o manual: próximo, técnico, confiante e leve. Use "você" e "a gente", frases curtas terminadas em ponto, sem superlativos. Exemplos já usados: "Você decide. A pessoa recebe o aviso na hora.", "Ninguém por aqui.", "Tudo revisado."

## Assets
- Ícones: [Lucide](https://lucide.dev) (home, users, clock, calendar, bell, search, plus, x, chevron-right, arrow-right).
- Fontes: Red Hat Display e Red Hat Text (Google Fonts).
- Não há imagens. Os avatares são iniciais; troque por foto quando houver.
- O manual da marca está em `referencia/manual-de-marca-praxis.pdf`.

## Files
- `praxis.rh Desktop.dc.html`: protótipo desktop só com as versões aprovadas (Início C, Pessoas C, Ponto, Ausências). Tem uma prop `telaInicial` (Início/Pessoas).
- `praxis.rh Mobile.dc.html`: as quatro telas mobile lado a lado, cada uma navegável.
- `support.js`: runtime necessário para abrir os `.dc.html` no navegador.
- `referencia/manual-de-marca-praxis.pdf`: manual de marca Praxis v2.
- `screenshots/`: capturas de referência. `desktop-0N-*` mostram o topo e o corpo de cada tela, com cerca de 900px de largura (por isso algumas seções aparecem empilhadas). `mobile-0N-*` mostram a primeira dobra de cada tela no celular.
