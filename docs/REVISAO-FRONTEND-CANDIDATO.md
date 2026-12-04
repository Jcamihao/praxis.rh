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
- e2e dos casos acima: não escrito (ALTO 3).
- Foco e leitor de tela em navegador real: testado só em jsdom.
