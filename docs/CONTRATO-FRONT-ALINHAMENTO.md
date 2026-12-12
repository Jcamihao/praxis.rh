# Contrato do front: alinhar o painel ao design e ao backend novo

Fatia pedida pelo dono em 2026-12-05 (design e brandbook v3 recebidos no mesmo dia). **Só front** (`frontend/`), Angular 20, standalone, Signals. Começa depois que o backend das fatias `PEDIDOS-AUSENCIA` e `PAINEL-INICIO` estiver na `develop` (os contratos de API são `docs/CONTRATO-LEMBRETES.md`, `CONTRATO-PESSOAS.md`, `CONTRATO-FERIAS.md`, `CONTRATO-PONTO.md`, `CONTRATO-INDICADORES.md`, `CONTRATO-PEDIDOS-AUSENCIA.md` e `CONTRATO-PAINEL-INICIO.md`; se o front precisar de algo que a API não dá, registre em "Pedidos ao backend" ao fim deste arquivo e não invente rota).

Referência visual (alta fidelidade, direção "C · Editorial"), atualizada em 2026-12-05 com o brandbook v3 (`marca/brandbook-v3.dc.html`): `frontend/design/ref-dashboard/` (`design_handoff_praxis_rh/README.md` e `screenshots/` das quatro telas principais em desktop e mobile, `HANDOFF-DESIGN.md`, `praxis.rh Dashboard.dc.html`, `praxis.rh Mobile.dc.html`, `praxis.rh Admissão · Painel.dc.html` (lista, nova admissão e detalhe), `praxis.rh Admissão · Candidato.dc.html` (portal do candidato), `praxis.rh Admissão · Rodada 2.dc.html` (lembretes), `praxis.rh Admissão · Guia.dc.html`, `ui_kits/`, `components/`, `tokens/`, `guidelines/`). Novidade do v3: **pastéis** (rosa `#F7CDEA`, amarelo `#F4D56A`, azul `#C3D2F0`, lavanda `#A9BFEA`, areia `#EDD47A`, oliva `#AEBB7F`) só em etiquetas (`Tag`), avisos de erro e sucesso e avatares, sempre com texto preto; nunca em botão, ação ou texto, nem como único portador de informação; a cor do avatar sai do nome (mesma pessoa, mesma cor). Os tokens `--pastel-*`, `--tag-*`, `--notice-*` e `--avatar-*` estão em `tokens/colors.css`. Os `.dc.html` e `.jsx` são **protótipos**: recriar em Angular com os tokens do projeto, não copiar. Marca: preto `#0B0B0C`, branco, azul céu `#38B6FF`, Red Hat Display e Red Hat Text; texto sobre azul é sempre preto.

## 1. Regra de estrutura (pedido do dono, "importantíssimo")

**Nada inline.** Proibido `template:` e `styles:` dentro de `@Component`; só `templateUrl` e `styleUrl`. Cada tela fica **em pasta própria** com arquivos separados:

```
src/app/funcionalidades/<funcionalidade>/apresentacao/<tela>/
  <tela>.html          (template)
  <tela>.scss          (estilo da tela)
  <tela>.ts            (componente: só apresentação e ligação com o service)
  <tela>.service.ts    (service da tela: estado em Signals e orquestração dos use-cases; só quando a tela precisar)
  <tela>.spec.ts       (teste do componente)
  <tela>.service.spec.ts
```

- Subcomponentes de uma tela (linha de pessoa, cartão de pedido, barra do banco de horas) ficam em **subpasta da própria tela** com os mesmos 3 arquivos. Se mais de uma tela usar, sobe para `compartilhado/<componente>/`.
- Clean Architecture e SOLID como já está na base: `dominio/` (tipos e regras puras), `aplicacao/` (use-cases e portas `Repositorio*`), `infra/` (adaptadores HTTP), `apresentacao/` (telas). O service da tela **não** chama `HttpClient`: chama use-cases. Componente sem regra de negócio, sem cálculo de data/saldo (isso é domínio ou backend).
- `app.ts` e `compartilhado/dialogo-modal.ts` hoje têm template ou estilo inline: **migrar** para arquivos separados nesta fatia.
- **Migrar as telas atuais** de `funcionalidades/admissoes/apresentacao/`, `empresas/apresentacao/`, `auth/apresentacao/` e `candidato/apresentacao/` (e `compartilhado/moldura`) para o mesmo padrão de pasta por tela, **sem mudar comportamento**: antes e depois, os mesmos testes verdes, e2e do analista e do candidato verdes. Fazer a migração num commit separado (só mover e ajustar imports), antes das telas novas.
- Revisor reprova qualquer inline (`grep -rn "template:\|styles:" src/app` tem de voltar vazio fora de `*.spec.ts`).

## 2. Navegação e moldura

Topo preto com logo, navegação em pílula e avatar (design). Itens, na ordem, visíveis só se o módulo estiver ligado em `GET /auth/eu` (`modulos`): **Início** (`PESSOAS`), **Pessoas** (`PESSOAS`), **Admissões** (`ADMISSAO`; com Empresas dentro), **Ponto** (`PONTO`), **Ausências** (`FERIAS`), **Lembretes** (sempre). Mobile: barra inferior. Rota inicial = Início se `PESSOAS` ligado, senão a primeira disponível. Guarda `exigeModulo` para cada rota. Sem acesso: `/sem-acesso`.

## 3. Telas e endpoints

| Tela (pasta) | Rota | Endpoints | Notas do design |
|---|---|---|---|
| `inicio` | `/` | `GET /inicio`, `POST /ausencias/:id/aprovar` e `/recusar`, `/desfazer-decisao`, `POST /ponto/pendencias/:vinculoId/:dia/lembrar` | Hero preto: saudação e data por extenso calculadas no front (fuso São Paulo), quatro frases (na empresa, atrasos, ausentes, pedidos) que levam às telas filtradas; 01 Chegadas (linha do tempo 07:45 a 10:00, azul = atrasado), 02 Pedidos, 03 Ponto pendente; Lembretes do resumo como faixa curta |
| `pessoas` | `/pessoas` | `GET /pessoas/painel`, `GET /pessoas/:id` | Hero com título, busca e "+ Adicionar pessoa"; filtros Todos/Na empresa/Atrasados/Ausentes/Em férias com contadores; seções por área; linha expansível (uma por vez) com desde, gestor, saldo de férias e banco de horas; vazio "Ninguém por aqui." com "Limpar filtros" |
| `pessoa-nova` e `pessoa-detalhe` | `/pessoas/nova`, `/pessoas/:id` | `POST /pessoas`, `PATCH /pessoas/:id`, `POST /pessoas/:id/vinculos`, `PATCH /vinculos/:id` | Cadastro e edição com máscaras de CPF e telefone já usadas; vínculo com empresa, cargo, área, gestor, datas; erros 409 e 422 com texto do contrato |
| `ponto` | `/ponto` | `GET /ponto/hoje`, `/ponto/pendencias`, `/ponto/banco-horas`, `PUT /ponto/:vinculoId/:dia`, `DELETE`, `POST .../lembrar` | Hero com 4 números; 01 Pendências (Lembrar/Lembrado, Ajustar abre diálogo com 4 batidas, Desfazer); 02 Hoje (tabela Pessoa, Entrada, Intervalo, Retorno, Horas); 03 Banco de horas (barras divergentes, positivo preto à direita, negativo azul à esquerda) |
| `ponto-pessoa` | `/ponto/:vinculoId` | `GET /ponto/:vinculoId?mes`, jornada, ajustes de banco, feriados | Mês, jornada, ajuste de banco e feriados do escritório (telas simples, fora do design: seguir os componentes do kit) |
| `ausencias` | `/ausencias` | `GET /ausencias/resumo`, `/pedidos`, `/calendario`, `/saldos`, `POST .../aprovar|recusar|desfazer-decisao`, `POST /ausencias/pedidos` | Hero com 3 números; 01 Pedidos (Aceitar/Recusar/"• Aceito" com Desfazer); 02 Calendário gantt de 49 dias (aprovada = barra preta, pedida = branca com borda azul, recusada some, linha "hoje" azul); 03 Saldos (4 maiores, clicar abre a pessoa); diálogo "Novo pedido" |
| `lembretes` | `/lembretes` | `GET /lembretes`, `/resumo`, `POST`, `PATCH`, `concluir`, `reabrir`, `DELETE` | Conforme "Rodada 2": lista Atrasados, Hoje, Próximos, Concluídos; criar com título, data e admissão opcional; 403 ao apagar lembrete de outro (analista) com mensagem do contrato |
| `admissoes` (existente, redesenhada) | `/admissoes`, `/admissoes/nova`, `/admissoes/:id` | `GET /admissoes`, `/admissoes/indicadores`, `POST /admissoes`, detalhe e conferência como hoje | Seguir `Admissão · Painel` (lista, nova admissão, detalhe). Trocar o cálculo "nesta página" pela rota nova; some o texto "nesta página"; etiquetas de situação com os pastéis do v3 |
| `candidato` (existente, redesenhada) | `/candidato/:token` | rotas públicas atuais | Seguir `Admissão · Candidato` (documentos, enviar, lista vazia); mesmo estado para todos os documentos; sem mudar o contrato da API |

Estados em **toda** tela: carregando (skeleton), vazio, erro com tentar de novo, 401 (volta ao login), 403 de módulo e 429 (mensagem com segundos, como na tela do candidato). Textos seguem o tom do manual: frases curtas terminadas em ponto, sem superlativo. Textos novos que o design não traz entram em lista "Textos a validar pelo dono" no relatório.

## 4. Qualidade (gates)

- `ng build` sem aviso de orçamento; ESLint e Prettier sem erro; sem `any`; sem inline (regra da seção 1).
- Testes: componente de cada tela (estados carregando, vazio, erro e sucesso), service da tela, use-cases e adaptadores HTTP (contra o contrato). Fusos `UTC`, `America/Sao_Paulo` e `Asia/Tokyo` nos testes de data, como no front do candidato.
- Acessibilidade: foco visível, rótulos, contraste AA medido, navegação por teclado nos diálogos e no `+` expansível; alvo de toque de 44 px no celular.
- E2E Playwright (Chromium, desktop e celular) do fluxo logado: Início, Pessoas, Ponto, Ausências e Lembretes contra o backend real, com a pilha descrita no `docs/HANDOFF.md`.
- Nenhum dado pessoal em `localStorage`, URL ou log.

## 5. Decisões minhas para o dono revisar

1. Início e Pessoas dependem do módulo `PESSOAS`; Ponto e Ausências aparecem só com `PONTO` e `FERIAS` ligados.
2. Lembretes não depende de módulo.
3. Notificação ("sino") fica como visual sem função, porque não há infraestrutura de aviso.
4. Telas de jornada, ajustes de banco e feriados não existem no design: ficam simples, no kit.
5. Foto de avatar: só iniciais, como no design.

## Pedidos ao backend (preencher durante o trabalho)

1. **Início com teto de 500 vínculos.** **Resolvido (2026-12-07).** O teto (`LIMITE_VINCULOS`) subiu de 500 para 2000, constante única do início, do painel e do Ponto; acima disso continua o 422 com a mensagem, que a tela já mostra. Decisão registrada em `CONTRATO-PAINEL-INICIO.md`.

2. **Apagar dado pessoal já salvo.** **Resolvido (2026-12-07).** `PATCH /pessoas/:id` aceita `null` explícito em cpf, RG, nascimento, endereço e telefone (limpa o valor salvo); `nome` continua recusando `null` (400). A tela deixou de bloquear: campo esvaziado é enviado como `null`, e a mensagem antiga saiu. Registrado em `CONTRATO-PESSOAS.md` (decisão 9).
3. **Candidato sem resumo de confirmação nem passos.** O design do candidato tem um resumo antes de enviar e navegação por passos; isso muda o fluxo e não foi feito. Nenhuma rota nova é necessária; é decisão de produto.

Decisão do dono (2026-12-05, registrada na revisão da etapa 2): **não** haverá `POST /pessoas/painel/buscar`. A busca de Pessoas fica no front, sobre a lista já carregada (até 500 itens), e só o filtro de situação vai à API. O termo digitado nunca vai para a URL.

## Pendências explícitas (fora da etapa 2, não implementar antes da etapa indicada)

Itens do design que a etapa 2 deixou de propósito, para não entregar botão sem ação:

- **Etapas 3 e 4 (Ponto e Ausências):** Início sem os botões Aceitar, Recusar e Desfazer dos pedidos, sem o botão Lembrar das pendências de ponto e sem o texto "Você decide. A pessoa recebe o aviso na hora." (o texto atual é "Pedidos de ausência esperando decisão."); a frase "N pedidos para você." não é link até existir a tela Ausências; na lista de chegadas do celular falta o botão "Ver as N entradas" (leva ao Ponto); "Lembretes" do Início é só um resumo em texto, sem link, até existir `/lembretes`.
- **Etapa 4 (Pessoas, cadastro):** botão "+ Adicionar pessoa" no hero de Pessoas (leva a `/pessoas/nova`) e a busca por ID do vínculo (hoje só nome e cargo).
- **Navegação:** itens Ponto, Ausências e Lembretes entram na moldura junto das suas telas.
- **Início, marca das 09:00:** a linha tracejada de 09:00 da linha do tempo não existe porque `GET /inicio` não devolve a entrada prevista de cada pessoa (o azul vem de `atrasado`); o texto diz "Azul chegou depois do horário." Se o dono quiser a marca, pedir `entradaPrevista` ao backend.
