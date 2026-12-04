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
- Capturas de tela contra o design: depois.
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
