# Textos a validar pelo dono

Textos novos que o design do praxis.rh não traz, ou que trocam o texto do design. Consolidado das etapas 2, 3 e 4 do front (`.superpowers/sdd/front/etapa-*-review-report.md` e `etapa-4-dev-report.md`) e da etapa 5 (2026-12-05). Cada item é um pedido de aprovação: se o dono trocar, o texto muda no código e no teste da tela.

Regra de tom: frase curta, terminada em ponto, sem superlativo.

## Início

- "Cada ponto é uma entrada. Azul chegou depois do horário." (o design diz "depois das 09:00"; a marca das 09:00 não existe, ver Pedidos ao backend).
- "Pedidos de ausência esperando decisão." (design: "Você decide. A pessoa recebe o aviso na hora."; o aviso ao colaborador não existe, então o texto não promete).
- "Ponto." como título da seção 03, e "Registros que ficaram faltando." como subtítulo.
- "Sem registro em 04/12." nos cartões de pendência de ponto.
- "N para revisar" (contagem de pedidos).
- "Ninguém registrou entrada hoje.", "Nenhum pedido pendente.", "Nenhum registro faltando."
- Aviso "Decisão desfeita." e "Lembrete registrado." (aviso de ação).

## Pessoas

- Placeholder da busca: "Nome ou cargo" (design: "Nome, cargo ou ID"; a busca por ID do vínculo ainda não existe).
- "Nenhum vínculo ativo para hoje." (estado vazio de lista).
- Botão "+ Adicionar pessoa" (no hero da lista e no cadastro).
- "Nova pessoa." (título do cadastro). Subtítulo: "Quem trabalha na empresa. Dados pessoais você completa depois, no cadastro."
- Botão "Salvar pessoa". Erro de criação parcial: "A pessoa foi criada, mas o vínculo não. Confira os dados e salve de novo."
- Rótulos de gestor e desligamento: "Sem gestor", "Gestor definido", "Desligamento (vazio = ativo)".
- Avisos: "Dados salvos.", "Vínculo salvo.".
- Vazio do vínculo: "Sem vínculo ainda.", "Nenhuma admissão ligada a esta pessoa."
- Validações: "Informe o nome da pessoa.", "Escolha a empresa.", "Informe o cargo.", "O nome aceita até 120 caracteres.", "A área aceita até 60 caracteres.".
- "Um dado já salvo não pode ficar vazio. Troque pelo valor certo." (bloqueio de limpar dado salvo; depende do Pedido ao backend 2).

## Ponto

- "Dia de folga" (situação NAO_UTIL).
- "Dia útil sem registro. Ajuste ou lembre quem esqueceu."
- "Nenhuma pendência de ponto.", "Sem saldo para mostrar."
- "Desfazer o ajuste."
- Texto do diálogo de desfazer: "Isso apaga todas as batidas de {nome} no dia {data}, não só o ajuste. A pendência volta para a lista." Botão "Apagar batidas do dia". (O desfazer apaga a marcação inteira do dia; decisão do dono pendente, ver relatório da etapa 3.)
- Avisos "Lembrete registrado.", "Registro ajustado.", "Ajuste desfeito.".

## Ausências

- "Você decide. Pedidos de ausência esperando decisão." (o primeiro trecho é o do design; o segundo é o texto atual da tela. Escolher um.)
- "Aceite ou recuse. A decisão vale até alguém desfazer."
- "Barra preta é aprovada. Borda azul é pedido."
- "Nenhum pedido esperando decisão.", "Nenhuma ausência neste período.", "Ninguém com saldo de férias."
- Subtítulo do nome no calendário, "{tipo}, {situação}" (ex.: "Férias, pendente", "Atestado, aprovada"). Mostra só a primeira barra da pessoa. Texto novo da etapa 5.
- Avisos "Pedido aceito.", "Pedido recusado.", "Decisão desfeita.", "Pedido criado.".

## Lembretes

- Título "Lembretes."; "{n} aberto(s). Tarefas curtas com data. Ninguém é avisado sozinho."
- "+ Novo lembrete", "Nenhum lembrete por aqui.", "Escreva o que precisa ser feito.", "Use até 120 caracteres.", "Informe a data.", "Criar lembrete", "Apagar lembrete".
- Confirmação de apagar: "\"{título}\" some da lista. Não dá para desfazer."
- Vencimento: "Vence hoje.", "Vence amanhã.", "Vence em N dias.", "Venceu em DD/MM/AAAA.", "Concluído."
- Avisos "Lembrete criado.", "Lembrete concluído.", "Lembrete reaberto.", "Lembrete apagado.".
- Erro de carregamento: "Não foi possível carregar os lembretes."
- Tela sem texto no design: a lista Atrasados, Hoje, Próximos e Concluídos foi feita pelo contrato, não pelo visual. O dono confirma se é isso mesmo.

## Admissões

- Textos trocados no painel: "abertas", "começam em até 7 dias", "para conferir" (sem "nesta página").

## Candidato

- Nenhum texto novo registrado nas etapas 2 a 4. Resumo de confirmação e passos não foram feitos (ver Pedidos ao backend).

## Geral

- "Seu escritório não liberou nenhum módulo para o seu usuário. Fale com o administrador." (tela de sem acesso).
- "Você não tem acesso a este módulo." (403 de módulo).
- "Muitas tentativas. Tente de novo em N segundos." (429).
- "Tentar de novo" (botão de erro, já no design de Ausências).
