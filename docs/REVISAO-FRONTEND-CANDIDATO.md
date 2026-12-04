# Revisão do front do candidato

Data: 2026-12-04. Branch: feat/front-candidato. Escopo: Tarefas 1 a 3 do plano (itens ALTO 1-3, MÉDIO 4-10, BAIXO).

## Bate com o design

- Textos de título: "Sua admissão.", "Dados pessoais", "Documentos", "Tudo certo. Seu RH vai conferir os documentos.".
- Subtexto da confirmação: "Se o RH pedir, você pode reenviar qualquer documento por este mesmo link.".
- Botão do passo 1: "Salvar" (durante envio: "Salvando…").
- Rótulos de situação: Falta, Enviado, Ilegível; ação Enviar (falta) ou Reenviar.
- Aviso de ilegível: "Envie uma foto mais nítida ou um arquivo legível.".
- Fechada: "Não é mais preciso enviar nada por aqui. Fale com o RH se tiver dúvida.".

## Difere do design

- Tela "Dados salvos. Ir para documentos" não existe: depois de salvar, avança direto (decisão do dono).
- Seletor Câmera / Galeria / Arquivos não existe: um campo de arquivo só (decisão do dono).
- Botão "Ver meus documentos" na confirmação não existe.
- Cor de foco: o design usa #38B6FF; o painel usa foco preto/branco.
- Textos de fechada2 e confirmaSub estão marcados "REVISAR" no design; usados como estão.

## Casos de erro para o e2e (ALTO 3, não escritos agora)

- 404 em abrir e em escrita: tela de link inválido.
- 409 em salvar e em enviar: tela fechada.
- 413 e 415 no envio: mensagens de tamanho e formato.
- 422 de CPF e de data de nascimento.
- 429 em salvar (espera em minutos acima de 60 s) e em enviar ("Muitos envios").
- 400 de arquivo vazio.
- Situação desconhecida da API vira Falta.
- Lista de documentos vazia: "Nenhum documento para enviar. Fale com o RH.".
- Token ausente ou errado: tela de link inválido, sem token na barra.
- Falha de rede (status 0) em abrir, salvar e enviar.

## Verificações desta etapa

- Ciclos de import em frontend/src/app (86 arquivos, script descartável fora do repo): nenhum. Script validado com ciclo plantado.
- Inicializadores de campo lendo constante importada: só lista-documentos (já corrigido por acessor). Os TEXTO_* de tela-candidato são constantes do próprio módulo: mantidos.
- Spec por arquivo: ver relatório de commits.

## NÃO verificado

- Suíte completa: adiada para o fim da Tarefa 4.
- Capturas de tela contra o design: feitas, ver seção "Capturas e contraste (2026-12-04)".
- e2e: ver seção "E2E do candidato" (rodado em rodadas com banco novo; o fluxo com a API simulada é coberto em page.route()).
- Foco e leitor de tela em navegador real: testado só em jsdom.

## E2E do candidato (2026-12-04)

Pilha descartável por rodada (Postgres 16 em `--memory 384m --cpus 0.5`, porta 5437; Nest de produção em 3210; `e2e/servidor.mjs` em 3200). Banco novo a cada rodada. Segredos só em variável de ambiente.

Contagens (todas verdes no commit c3cadbd + ae63fe3):

- Rodada 1: desktop 19/19, celular 19/19.
- Rodada 2: desktop 19/19, celular 19/19.
- Rodada 3: desktop 19/19, celular 19/19.
- E2E do analista (desktop, uma vez): 11/11.

Defeitos reais que o e2e achou e foram corrigidos:

- `5afbdb6` fix: a API manda `null` em dado não preenchido e a abertura do link quebrava em `trim()` ("Não foi possível abrir agora"). Normalização na borda HTTP, com teste unitário.
- `ae63fe3` fix: no celular, cabeçalho e tabela de empresas/admissões passavam de 390 px e o clique do admin era interceptado. CSS apenas; a cobertura é a checagem de rolagem horizontal no e2e.

Achado não corrigido (suspeita, não provado): na tela de modelo de documentos, no celular, o botão "Adicionar" foi interceptado por um item da lista. O e2e do candidato prepara o modelo pela API (mesmo padrão obrigatório=true da tela), então isso não bloqueia o fluxo do candidato.

Premissas de teste corrigidas (não do app): botão "Salvar" (era "Salvar dados"); link "Modelo de documentos" buscado dentro da linha da empresa (banco compartilhado entre projetos); casos simulados com corpo de admissão no 200.

Casos de erro cobertos (ALTO 3): 409 em salvar e em enviar leva à tela de fechada; 429 na abertura mostra a espera em minutos; 429 no envio mostra "Muitos envios. Tente mais tarde."; 413 e 415 da API; 5xx e falha de rede na abertura, com o botão repetindo; token só em memória (recarregar sem token mostra link inválido). Token errado e ausente usam a API real (uma falha de token por rodada, dentro do limite de 20 por 15 min).

Não verificado no e2e: navegação dentro do app para `/admissao` sem recarregar (o token em memória continua valendo nessa sessão); CNPJ e demais validações de empresa no celular; sessão expirada do candidato.

## Capturas e contraste (2026-12-04)

Capturas do app (e2e com API simulada por `page.route`, front de desenvolvimento, sem Nest/Postgres; uma pilha por vez): `/tmp/claude-1000/s/592239005753/scratchpad/capturas-candidato/app/`, 16 arquivos (8 telas x 390x844 e 1440x900).

Capturas do design (canvas HTML, estados acionados pelos chips): `/tmp/claude-1000/s/592239005753/scratchpad/capturas-candidato/design/`. Os frames do design são de celular (390 px), com os mesmos nomes do app. Para 1440x900 há só `design-1440x900-pagina-inteira.png`, porque o design não tem frame de desktop.

Bate com o design:

- Textos de link inválido, erro de abertura ("Não foi possível abrir agora. Tente de novo.", botão "Tentar de novo"), fechada ("Recebemos seus dados.") e confirmação ("Tudo certo. Seu RH vai conferir os documentos.").
- Texto de formatos ("Envie foto ou PDF de cada documento. PDF, JPG ou PNG, até 5 MB.") e "Preencha este campo.".
- Situações FALTA, ENVIADO e ILEGÍVEL com a mesma palavra nos dois.

Difere do design (e por quê):

1. Link inválido e erro de abertura: o app alinha ao topo e não tem ícone; o design centraliza e põe ícone circular. O app é página comum, não moldura de celular, e o ícone não foi implementado.
2. Erro de abertura: o app usa faixa com barra à esquerda e botão preto; o design usa título grande e botão azul (#38B6FF). Escolha de cor do app. O token `--prax-azul` diz que azul serve a botões, então é decisão a validar, não erro de token.
3. Dados pessoais: "Nome" no app é texto simples; no design é caixa cinza bloqueada com cadeado. O app não tem o estado bloqueado visual.
4. Data de nascimento: o app usa input nativo (no Chromium em inglês aparece mm/dd/aaaa); o design usa texto dd/mm/aaaa com máscara. Escolha de implementação; o formato exibido depende do idioma do navegador.
5. Erros de campo: o app mostra texto com barra à esquerda; o design mostra ícone de alerta e borda preta no campo. A mensagem "A data de nascimento não pode ser no futuro." existe nos dois.
6. Mensagem de data incompleta: o design tem "Informe a data completa: dia, mês e ano." (marcada REVISAR); o app não tem essa mensagem.
7. Topo: o app é cartão arredondado com "Início em N dias."; o design é faixa escura cheia com pílula e ícone de calendário. Os números (7 e 14 dias) são dados de exemplo, não diferença.
8. Foco: o app mostra contorno preto no título ("Dados pessoais", "Documentos") ao entrar na etapa, porque o título recebe foco para leitor de tela. O design não mostra. Decisão a validar: manter o anel ou ocultar (sem mudança neste ciclo).
9. Documentos: o app mostra símbolo de situação (círculo vazio, ponto, quadrado) e botão Enviar/Reenviar. O design mostra pílula preta e o nome do arquivo enviado. O app não mostra nome porque a API não devolve esse dado.
10. Fechada: o design tem ícone circular preto com check; o app não tem ícone.
11. Confirmação: o design tem ícone azul, lista dos documentos enviados e botão "Ver meus documentos". O app não tem lista nem botão (não há essa ação no código, verificado por grep).
12. Diferença conhecida, sem tela no app: "Dados salvos." (o design mostra etapa 1 como "Salvos." depois de salvar) e seletor Câmera/Galeria antes do envio. O app não tem nenhum dos dois. O envio usa o seletor padrão do navegador; não há atributo `capture` no código do candidato.

Contraste (WCAG 2.x, calculado a partir de `styles/tokens/tokens.css`):

| Par | Razão | Situação |
|---|---|---|
| Preto #0B0B0C sobre fundo #F4F4F2 | 17,86:1 | passa |
| Cinza #55555A sobre fundo #F4F4F2 (texto secundário do app) | 6,73:1 | passa |
| Cinza #55555A sobre branco #FFFFFF (campo) | 7,41:1 | passa |
| Branco sobre preto (botão do app) | 19,67:1 | passa |
| Preto sobre azul #38B6FF (botão do design) | 8,72:1 | passa |
| Azul sobre preto (faixa do topo) | 8,72:1 | passa |
| Cinza #B4B4B8 (`apoio-4`) sobre preto (topo) | 9,52:1 | passa |
| Azul sobre fundo #F4F4F2 (ponto do título, check do design) | 2,05:1 | abaixo de 3:1 para ícone que transmite estado |
| Cinza #8A8A8F sobre fundo (design) | 3,12:1 | abaixo de 4,5:1 para texto pequeno; o app não usa esse cinza no candidato |
| Cinza #A0A0A5 sobre fundo (design) | 2,36:1 | abaixo de 4,5:1; o app não usa esse cinza no candidato (só no login, fora do escopo) |

O azul sobre fundo (2,05:1) aparece no app só como ponto decorativo do título, e no design como check da confirmação. Se o check transmitir "enviado", precisa de contraste 3:1 ou de texto ao lado. Não corrigido neste ciclo.

Textos do design marcados REVISAR (validar com o dono; ver também HANDOFF):

- "A data de nascimento não pode ser no futuro." (app: igual)
- "Informe a data completa: dia, mês e ano." (app: não existe)
- "Preencha este campo." (app: igual)
- "Envie foto ou PDF de cada documento. PDF, JPG ou PNG, até 5 MB." (app: igual)
- "Recebemos seus dados." (app: igual)
- "Não é mais preciso enviar nada por aqui. Fale com o RH se tiver dúvida." (app: igual)
- "Se o RH pedir, você pode reenviar qualquer documento por este mesmo link." (app: igual)

NÃO verificado nesta etapa:

- Cor do placeholder dos campos (não medida; usa o padrão do navegador).
- Contraste medido no navegador (só cálculo pelos tokens).
- 1440x900 do design: só página inteira, sem comparação de frame.
- Leitura por leitor de tela e foco real em navegador (só jsdom e e2e).
- Estado "Falta" no design para documentos: o chip "Situações" mostrou ENVIADO e ILEGÍVEL; não houve captura separada de FALTA no design.
