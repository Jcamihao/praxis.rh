# Desvios do design (front)

Cada tela do front segue o protótipo do Claude Design. Aqui ficam só as diferenças que sobraram entre o app e o protótipo, com o motivo. Motivos possíveis: brandbook v3, falta de API, acessibilidade, texto que promete o que o sistema não faz.

## Rodada 3

### Lembretes (T1)

Referência: `frontend/design/ref-dashboard/praxis.rh Rodada 3.dc.html` (tela "1 · Lembretes"), `components/data/ReminderRow.jsx`, `components/feedback/Toast.jsx`.

Ligado à API existente (nenhuma rota nova): lista, criar, editar (PATCH, que o contrato já tinha), concluir, reabrir, apagar. Estados carregando, vazio, erro, 403 ao apagar. Concluir mostra o toast com Desfazer, que chama reabrir.

| Diferença | Motivo |
|---|---|
| Sem "Criado por Fulano" na linha. | Falta de API: o DTO do lembrete não traz o nome de quem criou. |
| Sem link "Admissão de Fulano" na linha e sem o campo "Admissão (opcional)" ao criar. | Falta de API: o DTO só traz `admissaoId`, sem o nome. Buscar o nome exigiria a lista de admissões, que depende do módulo Admissão (Lembretes vale para qualquer escritório). |
| O aviso de "você não pode apagar" aparece depois do 403 da API, e não antes (o protótipo decide pelo autor). Texto sem "Este foi criado por Fulano.". | Falta de API: o app não sabe quem criou. A mensagem do design foi mantida no resto. O botão "Marcar como concluído" some se o lembrete já está concluído. |
| Apagar não tem Desfazer no toast. | Falta de API: não existe rota para restaurar. Por isso o diálogo de confirmação ("some para toda a equipe") fica como único freio. |
| "Novo lembrete" é o painel branco no topo da lista, como no protótipo (não é diálogo). | Sem desvio. Registrado porque o pedido falava em diálogo e o protótipo mostra painel. |
| Texto de erro de carregamento: "Não deu para carregar os lembretes. Tente de novo." (o protótipo diz "Não foi possível carregar os lembretes."). | Brandbook v3, tom de voz (já corrigido em `fix/front-tom-de-voz`). |
| Borda dos campos de texto e data em `--prax-cinza` (#55555A, 1,5 px), não #D6D6D2. | Acessibilidade: a borda do protótipo tem contraste menor que 3:1 sobre branco (WCAG 1.4.11). |
| Botão Desfazer do toast com 44 px de altura (protótipo: 32 px). A pílula ficou com 52 px de altura mínima, a mesma do protótipo. | Acessibilidade: alvo de toque mínimo de 44 px (o e2e do celular confere). |
| Linha com texto centrado em 44 px (min-height) em vez de `padding-top: 9px`. | Consequência de não ter a segunda linha "Criado por": sem ela, o título ficaria 9 px abaixo do centro da caixa de concluir. |
| Números do hero (atrasados, para hoje, próximos) em `ul`/`li` com `aria-label`; o protótipo usa `div`. | Acessibilidade: leitor de tela anuncia a lista. Visual igual. |
| Hero ocupa a largura da moldura (margem lateral de 20 px), não o conteúdo centrado em 1360 px com 32 px de margem. | Moldura compartilhada (`Moldura`) é de outra tarefa; vale para todas as telas. |
| Celular: o ponto azul de "atrasado" no ícone de Lembretes do topo e a barra inferior com 4 abas não foram refeitos. | Fora da tela: pertencem à moldura compartilhada. |
| Rótulo do checkbox é "Marcar como concluído" igual em todas as linhas (como no protótipo); a linha é identificada pelo título ao lado. | Sem desvio. Anotado para testes: o e2e acha a linha pelo título. |
| O diálogo compartilhado (`DialogoModal`) passou a seguir o Dialog do kit: título 32/1,02, botão fechar com ícone, folha presa embaixo no celular. | Sem desvio do design; muda a aparência dos outros diálogos do app para o mesmo padrão do kit. |
| Ícones: o app usa o conjunto Lucide embutido (`Icone`), não o carregamento remoto do protótipo. | Brandbook (ícones de marca) e funcionamento offline. Foram adicionados lápis, lixeira, info, escudo-alerta, setas e recarregar. |

Não verificado: comparação pixel a pixel com o protótipo renderizado (feita só por captura lado a lado em 1440 e 390 px); o ponto azul de atrasado no topo do celular.

### Ausências, Novo pedido (T2)

Referência: `frontend/design/ref-dashboard/praxis.rh Rodada 3.dc.html` (tela "2 · Novo pedido de ausência"), `components/forms/ChoiceChips.jsx`, `components/feedback/SensitiveHint.jsx`.

Ligado à API existente (nenhuma rota nova): criar pedido (`POST /ausencias/pedidos`) e, ao escolher a pessoa, `GET /vinculos/:id/saldo-ferias` para o saldo e as regras de férias. A pessoa vem do painel de Pessoas (nome, cargo, admissão). Componentes novos do kit, em `compartilhado/`: `dica-sensivel` (SensitiveHint) e `chips-escolha` (ChoiceChips). O diálogo usa `DialogoModal` (folha embaixo no celular, conferido em 390 px) com largura de 620 px (`largura` é entrada nova do `DialogoModal`). Hero e texto da seção Pedidos ("Você decide. A decisão aparece para a equipe na hora.") como no protótipo; o botão Novo pedido saiu da seção e foi para o hero.

| Diferença | Motivo |
|---|---|
| A lista de Pedidos mantém Aceitar, Recusar, Desfazer e a linha com o tipo em texto, não a lista só de leitura com etiqueta colorida do protótipo. | Falta no protótipo: o fundo da tela de diálogo é um esboço. Sem os botões o DP não decide o pedido. |
| O hero tem dois números (pedidos para você, em férias agora). O app tinha um terceiro ("com atestado"); foi removido para seguir o design. | Sem desvio. Registrado porque tira uma informação que existia. |
| Tipos do diálogo: Férias, Licença, Atestado, Falta justificada. O tipo OUTRO da API não aparece. | O design não tem esse tipo. A API continua aceitando; só a tela não oferece. |
| O motivo tem limite de 200 caracteres (a API aceita 500). | Como no protótipo; 200 é mais restrito e seguro. |
| Regras de férias (12 meses, até 3 períodos, até 30 dias, dentro do saldo) são calculadas no front a partir do saldo por período aquisitivo. "Períodos usados" é a quantidade de frações do período a que as férias pertencem (último período completo antes do início). O saldo mostrado é o desse período, não a soma de todos. | Falta de API: não existe rota que devolva as regras prontas. A API confere de novo e o texto dela aparece no aviso. |
| Se a leitura do saldo falhar (ou o módulo Férias estiver desligado), o cartão de saldo e regras some e o pedido segue; a API decide. | Falta de API: sem saldo não há como calcular. |
| Não há esqueleto do diálogo inteiro. O esqueleto de 120 px aparece só no lugar do cartão de saldo enquanto a leitura chega. | O diálogo só abre depois da tela carregada, então não há estado de carregamento do formulário. |
| O erro "Não foi possível criar o pedido. Os dados continuam aqui." com Tentar de novo aparece só para falha sem texto do contrato (rede, 5xx). Erro 400 ou 409 da API aparece no aviso rosa com o texto dela. | Falta no protótipo: o design só tem o caso genérico; o texto do contrato diz mais ao usuário. |
| Borda dos campos em `--prax-cinza` (#55555A, 1,5 px), não #D6D6D2. | Acessibilidade: contraste de 3:1 em controles (WCAG 1.4.11), como em Lembretes. |
| O ponto azul do título do diálogo ficou com `aria-hidden`. | Acessibilidade: o ponto é decorativo e o contraste do azul sobre branco é 2,26:1; o e2e acusava. Visual igual. |
| Subtítulo do hero usa a data de hoje em São Paulo ("Sábado, 5 de dezembro."), não "Quinta, 3 de dezembro." | O protótipo usa dado fictício. |
| Calendário (gantt) e Saldos não foram refeitos: só ganharam o subcomponente `calendario-ausencias` para caber no orçamento de CSS de 4 kB. | Fora do escopo da tarefa (o protótipo não traz essas seções). |
| Datas em texto dd/mm/aaaa com máscara (como no protótipo), no lugar do seletor de data nativo. | Sem desvio. Muda o comportamento antigo do app. |

Verificado em 2026-12-05: captura lado a lado do diálogo em 1440 e 390 px contra o protótipo renderizado (pessoa escolhida, Férias, 05/01 a 16/01/2027). Espaçamentos e tipografia batem; o rótulo de 14 px usa `line-height: normal` como o protótipo. Não verificado: comparação pixel a pixel, a tela com a pessoa de menos de 12 meses ou com 3 períodos (só por teste unitário), leitor de tela.

Nota de teste: no spec do diálogo, `tipos = OPCOES_TIPO_PEDIDO` chegava `undefined` na rodada completa do `ng test` (e certo com o arquivo sozinho). Não achei a causa; `[...OPCOES_TIPO_PEDIDO]` resolve. Vale revisar se aparecer em outra tela.

