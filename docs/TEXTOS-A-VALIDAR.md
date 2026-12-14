# Textos a validar pelo dono

**Revisado contra o brandbook v3 em 2026-12-05** (seções "Tom de voz" e "Escrita na tela"). A seção "Passada de tom de voz" no fim lista o que mudou, antes e depois, por tela. Os textos citados nas seções acima já estão com a redação nova.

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
- Botão "Adicionar pessoa" (no hero da lista e no cadastro).
- "Nova pessoa." (título do cadastro). Subtítulo: "Quem trabalha na empresa. Dados pessoais você completa depois, no cadastro."
- Botão "Salvar pessoa". Erro de criação parcial: "A pessoa foi criada, mas o vínculo não. Confira os dados e salve de novo."
- Rótulos de gestor e desligamento: "Sem gestor", "Gestor definido", "Desligamento (vazio = ativo)".
- Avisos: "Dados salvos.", "Vínculo salvo.".
- Vazio do vínculo: "Sem vínculo ainda.", "Nenhuma admissão ligada a esta pessoa."
- Validações: "Informe o nome da pessoa.", "Escolha a empresa.", "Informe o cargo.", "Use até 120 caracteres no nome.", "Use até 60 caracteres na área.".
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

## Passada de tom de voz (brandbook v3, 2026-12-05)

Regras aplicadas: erro diz o que fazer e nunca repete o valor digitado; botão de ação sem ponto final e sem "+"; mensagem com ponto; sem exclamação, emoji ou "Ops"; humor só em estado vazio; nenhuma promessa que o sistema não cumpre. Todo erro agora usa o aviso rosa compartilhado (`prax-aviso-erro`: fundo rosa pastel, texto preto, borda de 2px, ícone e mensagem em negrito).

### Em todas as telas

- Falhas de carga e de ação: "Não foi possível X." -> "Não deu para X. Tente de novo." (mesmo padrão que o login já usava). Vale para início, pessoas, ponto, ausências, lembretes, empresas, admissões e candidato.
- Aviso de erro rosa com ícone, borda de 2px e negrito: antes só em Ausências; agora em Início, Ponto (tela e diálogo de ajuste, jornada, ajustes e feriados), Lembretes (tela e diálogos), Pessoas (lista, nova, detalhe), Admissões (lista, nova, detalhe), Candidato (abertura, dados, documentos), Empresas (lista, diálogo, modelo) e Login.
- Sem conexão: "Sem conexão com o servidor." -> "Sem conexão com o servidor. Confira a internet e tente de novo."
- 403: "Você não tem acesso a isso." -> "Você não tem acesso a isso. Fale com o administrador."; "Você não tem acesso a este módulo." -> "Você não tem acesso a este módulo. Fale com o administrador."
- 404: "Não encontramos o que você procurava." -> "Não encontramos isso. Volte e tente de novo."

### Auth

- Login, 401: "E-mail ou senha não conferem" (sem ponto) -> "E-mail ou senha não conferem. Tente de novo."
- Aviso de acesso negado: "Este módulo não está disponível para você." -> "Este módulo não está liberado para você. Fale com o administrador."

### Início

- Pedidos vazio: "Nenhum pedido pendente." -> "Nenhum pedido pendente. Pode respirar." (humor curto, só no vazio).
- Ações e erros: ver "Em todas as telas".

### Ausências e Lembretes

- Botões: "+ Novo pedido" -> "Novo pedido"; "+ Novo lembrete" -> "Novo lembrete".
- Erro de ação em Ausências: antes aviso azul com ícone; agora o mesmo aviso rosa dos outros.

### Pessoas

- Botão: "+ Adicionar pessoa" -> "Adicionar pessoa".
- Validações: "O nome aceita até 120 caracteres." -> "Use até 120 caracteres no nome."; "O cargo aceita até 120 caracteres." -> "Use até 120 caracteres no cargo."; "A área aceita até 60 caracteres." -> "Use até 60 caracteres na área."

### Ponto

- "As batidas precisam estar em ordem." -> "Coloque as batidas em ordem de horário."
- "Informe minutos entre -720 e 720, diferentes de zero." -> "Use entre -720 e 720 minutos, e não zero."
- "O motivo tem até 200 caracteres." -> "Use até 200 caracteres no motivo."
- "A jornada diária vai de 60 a 720 minutos." -> "Use de 60 a 720 minutos na jornada diária."

### Empresas

- Vazio da lista: "Nenhuma empresa cadastrada." -> "Nenhuma empresa ainda. Cadastre a primeira."
- CNPJ: "CNPJ inválido." -> "CNPJ inválido. Confira os números." (mesmo padrão do CPF do candidato)
- Nome: "O nome aceita até 120 caracteres." -> "Use até 120 caracteres no nome."
- Modelo: "O modelo precisa de pelo menos um documento." -> "Adicione pelo menos um documento ao modelo."; "O modelo aceita no máximo 20 itens." -> "Use no máximo 20 itens no modelo."
- Modelo, tipo repetido (antes repetia o valor digitado): "O tipo CPF aparece mais de uma vez." -> "Há um tipo repetido. Deixe só um de cada."; "O tipo CPF já está na lista." -> "Esse tipo já está na lista. Escolha outro."

### Admissões

- Data de início: "Data de início deve ser uma data real em AAAA-MM-DD." -> "Use uma data real, no formato AAAA-MM-DD."
- Detalhe não encontrado: "Admissão não encontrada." -> "Não achamos esta admissão. Volte para a lista."
- Falha de exportação com espera: o aviso rosa mostra a mensagem seguida de "Tente de novo em N s." (antes parágrafo comum).
- Mantidos como aviso sério (preto, dado sensível ou ação sem volta): diálogo de exportação do CSV e confirmação de cancelamento.

### Candidato

- Data de nascimento: "A data de nascimento não pode ser no futuro." -> "Use uma data de nascimento que já passou."
- Falhas de abrir, salvar e enviar: "Não foi possível abrir/salvar/enviar agora. Tente de novo." -> "Não deu para abrir/salvar/enviar agora. Tente de novo."
- Erro de abertura: antes uma frase grande em Red Hat Display; agora o aviso rosa padrão com o botão "Tentar de novo".

### Não mexi (decisão do dono)

- Painel do login: "Admissão digital para escritórios de contabilidade." Resolvido em 2026-12-14: trocado por "Gestão de RH, módulo por módulo.". Estava desalinhado com a decisão de 2026-11-30 (RH para empresas em geral); troca de posicionamento, não de tom.
