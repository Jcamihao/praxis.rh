# Contrato da API do R1 (fluxo de admissão)

Status: rascunho da Task 1 do plano (`docs/superpowers/plans/2026-12-01-r1-fluxo.md`). Escrito em 2026-12-01 pelo dev da Task 1 (modelo executor: Haiku 5.5). Aguarda aprovação do dono antes da Task 2. Mudança de rota, campo ou erro entra aqui antes de entrar no código.

Este documento não tem fonte de verdade fora dele para o R1: as Tasks 2 a 6 seguem o que está aqui. Os nomes de rotas vêm da tabela "Rotas" do plano. Onde o plano não definiu um texto de erro ou um campo, o item está marcado como `(proposta)` ou `A DEFINIR` e aparece na seção 10.

## 1. Convenções gerais

- Base: JSON em UTF-8. Corpo de requisição em `application/json` com `charset=utf-8` (outro charset recebe 415 do app, como no R0). Corpo JSON até 1 MB (acima disso, 413). Upload é `multipart/form-data`, até 5 MB.
- Identificadores: UUID v4 em texto.
- Datas: `YYYY-MM-DD` para data pura (ex.: `dataInicio`, `nascimento`). Instantes em ISO 8601 UTC (ex.: `criadoEm`, `linkExpiraEm`).
- Validação de corpo: `ValidationPipe` com `whitelist` e `forbidNonWhitelisted`. Campo que não está na lista recebe 400. Erro de formato (tipo, tamanho, obrigatório) recebe 400 com `message` em lista de textos. Erro de regra de negócio que depende do valor (CPF e CNPJ com dígito verificador errado, data inválida) recebe 422.
- Valores digitados nunca voltam na mensagem de erro (CPF, CNPJ, nome, token).
- Identidade (escritório, usuário, papel) vem sempre do token de acesso (cookie). O corpo nunca traz `escritorioId` nem `usuarioId`.
- Paginação: parâmetros `limite` (padrão 20, proposta; máximo 50) e `pagina` (a partir de 1, padrão 1). Resposta paginada tem o formato `{"itens": [...], "total": N}`. Limite acima de 50 recebe 400.
- Respostas do painel que trazem dado pessoal: `Cache-Control: no-store` (proposta, igual às respostas de sessão do R0).
- Respostas públicas (rotas do candidato): ver seção 6.3.

### 1.1 Formato de erro

Todos os erros têm o campo `message`. Os erros já existentes no R0 vêm do Nest com `statusCode` e `error`, por exemplo:

```json
{"statusCode": 403, "message": "Modulo nao contratado"}
```

As respostas de link inválido (404) e de admissão fechada (409) seguem o mesmo formato do Nest; o que é fixo e testado é o status e o `message`. Ver seção 10, ponto 1.

### 1.2 Autenticação e CSRF (fluxo para o frontend)

As rotas do painel exigem o cookie `praxis_rh_acesso` (httpOnly, nunca lido pelo script). Para toda requisição que altera dado (POST, PUT, DELETE) com cookie de acesso, o frontend precisa:

1. Ler o valor do cookie `praxis_rh_csrf` (não é httpOnly, então o script lê).
2. Enviar o cabeçalho `x-csrf-token` com esse mesmo valor.
3. Enviar requisição com `Origin` igual a uma das origens em `PRAXIS_RH_ORIGENS`. Origem fora da lista recebe 403.

GET, HEAD e OPTIONS não exigem CSRF. Cabeçalho ausente, diferente ou com formato errado recebe 403 com `message: "Requisicao recusada"`.

Login e renovação: `POST /auth/login` e `POST /auth/renovar` não exigem CSRF, só `Origin` válida. O login recebe 401 com `Credenciais invalidas` para qualquer falha de credencial. Limite de falhas (5 por e-mail e 20 por IP em 15 minutos): 429 com cabeçalho `Retry-After` e `message: "Muitas tentativas. Tente mais tarde."`.

Quando o cookie de acesso vence (15 minutos), o painel chama `POST /auth/renovar`. Se a renovação falhar, o painel volta para a tela de login.

### 1.3 Cookies do R0 (já existentes, referência)

| Cookie | Conteúdo | Atributos | Caminho |
|---|---|---|---|
| `praxis_rh_acesso` | JWT de acesso (vale 15 min) | httpOnly, SameSite=Strict, Secure em produção | `/` |
| `praxis_rh_refresh` | token de renovação (vale 7 dias) | httpOnly, SameSite=Strict, Secure em produção | `/auth` |
| `praxis_rh_csrf` | token CSRF (vale 7 dias) | legível por script, SameSite=Strict, Secure em produção | `/` |

O cabeçalho do CSRF é `x-csrf-token`. As rotas públicas do candidato usam `x-link-token` (seção 6.1).

Rotas de sessão do R0 (fora da tabela de rotas do R1, listadas só como referência): `POST /auth/login`, `POST /auth/renovar` (204), `POST /auth/sair` (204), `POST /auth/sair-de-todos` (204), `GET /auth/eu`.

## 2. Enums e tipos padrão

### 2.1 StatusAdmissao

| Valor | Quando | Quem vê |
|---|---|---|
| `AGUARDANDO_CANDIDATO` | link criado e ainda falta dado ou documento obrigatório | painel e candidato (como `aberta`) |
| `EM_CONFERENCIA` | dados preenchidos e todo documento obrigatório enviado (ENVIADO ou APROVADO) | painel e candidato (como `aberta`) |
| `COMPLETA` | dados preenchidos e todo documento obrigatório APROVADO | painel |
| `CANCELADA` | analista cancelou; links revogados | painel |

`EXPORTADA` não existe no R1 (é do R2, ver a spec). O candidato nunca recebe o nome do status: recebe só `aberta` (boolean).

### 2.2 StatusDocumento

| Valor | Significado | No painel | No candidato |
|---|---|---|---|
| `PENDENTE` | ainda não enviado | Pendente | Falta |
| `ENVIADO` | enviado, aguarda conferência | Para conferir | Enviado |
| `APROVADO` | conferido e aceito pelo analista | Aprovado | Enviado |
| `ILEGIVEL` | analista marcou como ilegível; candidato deve reenviar | Ilegível | Ilegível |

Regra do candidato: a palavra "aprovado" nunca aparece para ele. APROVADO vira `ENVIADO` na resposta pública.

### 2.3 Tipos padrão de documento (modelo de empresa)

Todo modelo novo nasce com os 7 itens abaixo, nesta ordem. `obrigatorio` vem da coluna da tabela.

| Tipo | Obrigatório | Rótulo sugerido para a tela |
|---|---|---|
| `RG_CNH` | sim | RG ou CNH |
| `CPF` | sim | CPF |
| `COMPROVANTE_RESIDENCIA` | sim | Comprovante de residência |
| `FOTO_3X4` | não | Foto 3x4 |
| `CTPS` | sim | Carteira de trabalho (CTPS) |
| `TITULO_ELEITOR` | não | Título de eleitor |
| `CERTIDAO` | sim | Certidão de nascimento ou casamento |

Os tipos são editáveis por modelo (rota `PUT /empresas/:id/modelo`). Lista real a confirmar com o DP (decisão aberta do dono, design).

## 3. DTOs

### 3.1 EmpresaDto

```json
{
  "id": "00000000-0000-4000-8000-0000000000e1",
  "nome": "Empresa Teste Ltda",
  "cnpj": "11222333000181",
  "criadoEm": "2026-12-01T12:00:00.000Z"
}
```

- `cnpj`: só dígitos (14). A tela formata se quiser. Entrada aceita com máscara e espaços.
- `nome`: texto de 1 a 120 caracteres (proposta; o plano não fixa o limite).

### 3.2 ItemModeloDto

```json
{"tipo": "CPF", "obrigatorio": true}
```

- `tipo`: 1 a 40 caracteres, somente `A-Z`, `0-9` e `_`. Sem repetição na mesma lista.
- `obrigatorio`: boolean.
- Lista de 1 a 20 itens (plano). Lista vazia ou repetida recebe 422.

### 3.3 AdmissaoPainelDto (item da lista do painel)

```json
{
  "id": "00000000-0000-4000-8000-0000000000a1",
  "empresaNome": "Empresa Teste Ltda",
  "pessoaNome": "Maria Teste",
  "cargo": "Auxiliar administrativo",
  "dataInicio": "2026-12-15",
  "status": "EM_CONFERENCIA",
  "diasAteInicio": 14,
  "pendentes": 1,
  "paraConferir": 3
}
```

- `diasAteInicio`: inteiro. Hoje = 0, amanhã = 1, ontem = -1. Calculado no fuso `America/Sao_Paulo`.
- `pendentes`: quantidade de documentos obrigatórios em PENDENTE ou ILEGIVEL (número, não lista; ver seção 10, ponto 9).
- `paraConferir`: quantidade de documentos em ENVIADO.
- O token do link nunca aparece aqui.

### 3.4 AdmissaoDetalheDto (GET /admissoes/:id e respostas de conferência)

Inclui tudo de AdmissaoPainelDto, mais:

```json
{
  "...": "campos de AdmissaoPainelDto",
  "empresaClienteId": "00000000-0000-4000-8000-0000000000e1",
  "pessoa": {
    "id": "00000000-0000-4000-8000-0000000000f1",
    "nome": "Maria Teste",
    "cpf": "52998224725",
    "rg": "12.345.678-9",
    "nascimento": "1990-05-17",
    "endereco": "Rua Exemplo, 100, Centro",
    "telefone": "11999990000"
  },
  "documentos": [
    {
      "id": "00000000-0000-4000-8000-0000000000d1",
      "tipo": "CPF",
      "obrigatorio": true,
      "status": "ENVIADO",
      "mime": "application/pdf",
      "tamanho": 183042,
      "enviadoEm": "2026-12-02T10:00:00.000Z"
    }
  ]
}
```

- Dados da pessoa vêm decifrados. Nenhuma coluna cifrada aparece (nem `v1.` no texto).
- `documentos[].status`: PENDENTE, ENVIADO, APROVADO ou ILEGIVEL. Documento PENDENTE tem `mime`, `tamanho` e `enviadoEm` nulos.
- `arquivoId` nunca aparece (é interno).
- `pessoa.cpf` sai só com dígitos. Campos ainda vazios saem como `null` (proposta).

### 3.5 AdmissaoPublicaDto (respostas do candidato)

```json
{
  "empresaNome": "Empresa Teste Ltda",
  "cargo": "Auxiliar administrativo",
  "diasAteInicio": 14,
  "aberta": true,
  "dados": {
    "nome": "Maria Teste",
    "cpf": "52998224725",
    "rg": "12.345.678-9",
    "nascimento": "1990-05-17",
    "endereco": "Rua Exemplo, 100, Centro",
    "telefone": "11999990000"
  },
  "documentos": [
    {"tipo": "RG_CNH", "obrigatorio": true, "situacao": "ENVIADO"},
    {"tipo": "CPF", "obrigatorio": true, "situacao": "FALTA"},
    {"tipo": "FOTO_3X4", "obrigatorio": false, "situacao": "ILEGIVEL"}
  ]
}
```

- `situacao`: `ENVIADO` (vem de ENVIADO e de APROVADO), `FALTA` (vem de PENDENTE), `ILEGIVEL`.
- `aberta`: true quando o link vale e a admissão está AGUARDANDO_CANDIDATO ou EM_CONFERENCIA. (Definição da Task 5 não fixa o campo; ver seção 10, ponto 10.)
- Não contém `hashToken`, `escritorioId`, `arquivoId`, nem status interno.

## 4. Regras de paginação e de listas

- `GET /empresas`, `GET /admissoes`: `limite` (1 a 50, padrão 20 proposta), `pagina` (a partir de 1).
- `GET /admissoes`: `status` opcional, um dos valores de 2.1. Valor fora da lista: 400 (proposta).
- Ordenação: admissões por `criadoEm` decrescente; empresas por `nome` (proposta).

## 5. Rotas do painel

Todas exigem cookie de acesso e CSRF nas operações que alteram dado. Módulo indicado na coluna. Sem indicação de papel = ADMIN e ANALISTA.

Resumo (espelha a tabela "Rotas" do plano):

| Método e caminho | Papel | Módulo | Efeito |
|---|---|---|---|
| `POST /empresas` | ADMIN | ADMISSAO | cria empresa e modelo padrão |
| `GET /empresas` | todos | ADMISSAO | lista |
| `GET /empresas/:id` | todos | ADMISSAO | detalhe |
| `GET /empresas/:id/modelo` | todos | ADMISSAO | lê os itens |
| `PUT /empresas/:id/modelo` | ADMIN | ADMISSAO | substitui os itens |
| `POST /pessoas` | todos | PESSOAS | cria pessoa (nome) |
| `POST /pessoas/buscar` | todos | PESSOAS | busca por nome |
| `POST /admissoes` | todos | ADMISSAO | cria admissão, documentos e link |
| `POST /admissoes/:id/link` | todos | ADMISSAO | revoga o link atual e gera outro (aceita `enviarEmail`) |
| `POST /admissoes/:id/lembrar` | todos | ADMISSAO | cobra documentos pendentes por e-mail ao candidato |
| `GET /admissoes` | todos | ADMISSAO | painel |
| `GET /admissoes/:id` | todos | ADMISSAO | detalhe |
| `POST /admissoes/:id/documentos/:docId/aprovar` | todos | ADMISSAO | aprova documento |
| `POST /admissoes/:id/documentos/:docId/ilegivel` | todos | ADMISSAO | marca ilegível |
| `GET /admissoes/:id/documentos/:docId/arquivo` | todos | ADMISSAO | lê o arquivo |
| `POST /admissoes/:id/cancelar` | todos | ADMISSAO | cancela e revoga o link |

Nota de método: o plano lista os verbos `aprovar`, `ilegivel` e `cancelar` como POST e `arquivo` como GET. Os caminhos seguem o plano.

### 5.1 POST /empresas

- Papel: ADMIN. Módulo: ADMISSAO.
- Corpo:

| Campo | Tipo | Obrigatório | Limites | Exemplo |
|---|---|---|---|---|
| `nome` | texto | sim | 1 a 120 caracteres | `"Empresa Teste Ltda"` |
| `cnpj` | texto | sim | 14 dígitos após remover máscara e espaços; dígitos verificadores válidos | `"11.222.333/0001-81"` |

- Sucesso: 201.

```json
{"id": "00000000-0000-4000-8000-0000000000e1", "nome": "Empresa Teste Ltda", "cnpj": "11222333000181", "criadoEm": "2026-12-01T12:00:00.000Z"}
```

Cria a empresa e o modelo padrão (7 itens de 2.3) na mesma transação. Gera auditoria `CRIOU EmpresaCliente` (e `ModeloDocumentos`, se o plano de auditoria pedir).

- Erros:

| Status | message | Quando |
|---|---|---|
| 400 | lista de textos do validador | campo ausente, tipo errado, campo extra, nome vazio ou longo |
| 401 | `Unauthorized` | sem cookie de acesso ou token inválido |
| 403 | `Requisicao recusada` | CSRF ou Origin inválidos |
| 403 | `Forbidden resource` | papel ANALISTA |
| 403 | `Modulo nao contratado` | módulo ADMISSAO desligado no escritório |
| 409 | `cnpj ja cadastrado` (proposta) | CNPJ já existe no escritório |
| 422 | `cnpj invalido` | 14 dígitos mas dígito verificador errado, ou sequência repetida (ex.: 11111111111111) |

### 5.2 GET /empresas

- Papel: todos. Módulo: ADMISSAO.
- Parâmetros: `limite`, `pagina` (seção 4).
- Sucesso: 200.

```json
{"itens": [{"id": "00000000-0000-4000-8000-0000000000e1", "nome": "Empresa Teste Ltda", "cnpj": "11222333000181", "criadoEm": "2026-12-01T12:00:00.000Z"}], "total": 1}
```

- Erros: 400 (parâmetro inválido ou limite acima de 50), 401, 403 (módulo).

### 5.3 GET /empresas/:id

- Papel: todos. Módulo: ADMISSAO.
- Sucesso: 200 com EmpresaDto.
- Erros: 400 (id não é UUID, proposta), 401, 403 (módulo), 404 (empresa não existe neste escritório; texto `nao encontrado` (proposta)).

### 5.4 GET /empresas/:id/modelo

- Papel: todos. Módulo: ADMISSAO.
- Sucesso: 200 com lista de ItemModeloDto.

```json
[
  {"tipo": "RG_CNH", "obrigatorio": true},
  {"tipo": "FOTO_3X4", "obrigatorio": false}
]
```

- Erros: 400 (id inválido), 401, 403 (módulo), 404 (empresa não existe neste escritório).

### 5.5 PUT /empresas/:id/modelo

- Papel: ADMIN. Módulo: ADMISSAO.
- Corpo:

| Campo | Tipo | Obrigatório | Limites | Exemplo |
|---|---|---|---|---|
| `itens` | lista de ItemModeloDto | sim | 1 a 20 itens; `tipo` sem repetição; `tipo` 1 a 40 caracteres `[A-Z0-9_]` | `[{"tipo":"CPF","obrigatorio":true}]` |

- Sucesso: 200 com a lista salva (ItemModeloDto[]).
- Efeito: troca os itens. Admissões já criadas não mudam (cada admissão tem cópia dos documentos). Admissões novas usam o modelo novo.
- Erros: 400 (formato, `tipo` fora do padrão, campo extra), 401, 403 (papel ANALISTA: `Forbidden resource`; módulo: `Modulo nao contratado`), 404 (empresa), 422 (lista vazia ou tipo repetido; textos a definir, proposta: `modelo vazio` e `tipo repetido`).

### 5.6 POST /pessoas

- Papel: todos. Módulo: PESSOAS.
- Corpo:

| Campo | Tipo | Obrigatório | Limites | Exemplo |
|---|---|---|---|---|
| `nome` | texto | sim | 1 a 120 caracteres | `"Maria Teste"` |

Só o nome. CPF, RG, nascimento, endereço e telefone são preenchidos pelo candidato (seção 6.2).

- Sucesso: 201.

```json
{"id": "00000000-0000-4000-8000-0000000000f1", "nome": "Maria Teste"}
```

- Efeito: grava o nome cifrado. Auditoria `CRIOU Pessoa`.
- Erros: 400, 401, 403 (CSRF; módulo `Modulo nao contratado`).

### 5.7 POST /pessoas/buscar

- Papel: todos. Módulo: PESSOAS.
- Corpo:

| Campo | Tipo | Obrigatório | Limites | Exemplo |
|---|---|---|---|---|
| `termo` | texto | sim (pode ser vazio) | até 120 caracteres | `"maria"` |

- O termo vai no corpo, nunca na URL.
- Comparação sem acento e sem diferença de maiúscula. Termo vazio devolve os 50 mais recentes.
- Limite: lê até 500 pessoas do escritório, devolve no máximo 50.
- Sucesso: 200.

```json
[{"id": "00000000-0000-4000-8000-0000000000f1", "nome": "Maria Teste"}]
```

- Erros: 400, 401, 403 (CSRF; módulo).

### 5.8 POST /admissoes

- Papel: todos. Módulo: ADMISSAO.
- Corpo:

| Campo | Tipo | Obrigatório | Limites | Exemplo |
|---|---|---|---|---|
| `empresaClienteId` | UUID | sim | empresa do escritório | `"00000000-0000-4000-8000-0000000000e1"` |
| `pessoaId` | UUID | sim | pessoa do escritório | `"00000000-0000-4000-8000-0000000000f1"` |
| `cargo` | texto | sim | 1 a 80 caracteres | `"Auxiliar administrativo"` |
| `dataInicio` | data `YYYY-MM-DD` | sim | data real | `"2026-12-15"` |
| `email` | texto | não | e-mail do candidato (3 a 120, válido); salva em `Pessoa.email` (texto simples, como `telefone`) e dispara o e-mail do link | `"candidata@example.com"` |

- Sucesso: 201. O token aparece só nesta resposta.

```json
{
  "id": "00000000-0000-4000-8000-0000000000a1",
  "token": "<43 caracteres base64url, token de exemplo não real>",
  "linkExpiraEm": "2026-12-08T12:00:00.000Z",
  "emailLink": "FILA"
}
```

- `emailLink` (campo aditivo, 2026-12-09 — mensageria): o que aconteceu com o e-mail do link — `SEM_EMAIL` (nenhum `email` no corpo), `FILA` (enfileirado; a tentativa de envio corre depois do request, nunca atrasa o 201), `ENVIADO`/`FALHA`. O estado vivo da fila fica em `GET /mensagens` (papel ADMIN). E-mail inválido no corpo é 400.

- Efeito, numa transação: cria a admissão (AGUARDANDO_CANDIDATO); cria um documento PENDENTE por item do modelo da empresa (copia tipo e obrigatório); cria o link (validade de 7 dias a partir de agora; só o hash fica no banco); audita `CRIOU Admissao` e `GEROU_LINK`.
- O frontend monta o endereço do candidato com o token: `/admissao/<token>` (ver TELAS-R1.md). Decisão técnica do coordenador (2026-12-04), atualizada em 2026-12-11: o app vive na raiz do domínio (sem `/app/`) e a API fica em `/api/`, então a rota `/admissao/...` do app não colide com a API pública (`/api/publico/...`).
- Erros: 400 (formato, campo extra, data mal formatada), 401, 403 (CSRF; módulo), 404 (empresa ou pessoa não existem no escritório; texto `nao encontrado` (proposta)), 422 (`dataInicio` que não existe, como 2026-02-30; texto `data invalida` (proposta)).

### 5.9 POST /admissoes/:id/link

- Papel: todos. Módulo: ADMISSAO.
- Corpo: `{}` ou `{ "enviarEmail": true }` (aditivo, 2026-12-09). Qualquer outro campo: 400.
- Sucesso: 201 (proposta; o plano não fixa). Mesmo formato de POST /admissoes, sem `id`; com `emailLink` apenas quando `enviarEmail: true` (e nesse caso `ENVIADO`/`FALHA`/`FILA`/`SEM_EMAIL` — a tentativa espera o transporte).

```json
{"token": "<43 caracteres base64url, token de exemplo não real>", "linkExpiraEm": "2026-12-08T12:00:00.000Z"}
```

- Efeito: revoga os links ativos da admissão (grava `revogadoEm`) e gera um novo. Quem tinha o link antigo perde o acesso na hora. Auditoria `GEROU_LINK` e `REVOGOU_LINK`. Com `enviarEmail`, o e-mail leva o token NOVO e não passa pelo dedupe diário (o e-mail do dia anterior apontaria para link revogado).
- Erros: 401, 403 (CSRF; módulo), 404 (admissão não existe no escritório), 409 (admissão COMPLETA ou CANCELADA; texto `admissao fechada` (proposta, ver 1.1 e seção 10)).

### 5.9-bis POST /admissoes/:id/lembrar

- Papel: todos. Módulo: ADMISSAO. Corpo: vazio. (Novo em 2026-12-09 — mensageria.)
- Sucesso: 201 com `{ "email": "ENVIADO" }` — valores: `ENVIADO`, `FILA`, `FALHA`, `SEM_EMAIL` (pessoa sem e-mail; não é erro), `JA_ENVIADO_HOJE` (dedupe do dia).
- Regras: exige a config de lembretes do escritório ativa; um lembrete por dia por admissão (dedupe pela fila de mensagens); intervalo mínimo entre tentativas = `repetirACadaDias` da config; gera link novo (o anterior é revogado; o corpo do lembrete traz a contagem de documentos PENDENTE). Cada tentativa real (exceto `SEM_EMAIL` e `JA_ENVIADO_HOJE`) grava `LembreteAdmissaoEnviado` com `canal: "EMAIL"` — o histórico deixa de ser decorativo. O e-mail é auditado como `CRIOU MensagemEmail`.
- Erros: 401, 403 (CSRF; módulo), 404 (admissão não existe no escritório), 409 (`admissao fechada`), 422 (`lembretes desativados para este escritorio` | `intervalo entre lembretes`).

### 5.10 GET /admissoes

- Papel: todos. Módulo: ADMISSAO.
- Parâmetros: `status` (opcional, um de 2.1), `limite`, `pagina`.
- Sucesso: 200.

```json
{"itens": [ { "...": "AdmissaoPainelDto (3.3)" } ], "total": 1}
```

- Erros: 400 (status fora da lista, limite acima de 50), 401, 403 (módulo).

### 5.11 GET /admissoes/:id

- Papel: todos. Módulo: ADMISSAO.
- Sucesso: 200 com AdmissaoDetalheDto (3.4).
- Erros: 400 (id inválido), 401, 403 (módulo), 404 (não existe neste escritório; outro escritório recebe o mesmo 404).

### 5.12 POST /admissoes/:id/documentos/:docId/aprovar

- Papel: todos. Módulo: ADMISSAO. Corpo: vazio.
- Só aceita documento ENVIADO. Efeito: status APROVADO; preenche `conferidoPor` e `conferidoEm`; recalcula o estado da admissão (pode virar COMPLETA) com lock de linha; audita `APROVOU`.
- Sucesso: 200 com AdmissaoDetalheDto atualizado.
- Erros: 401, 403 (CSRF; módulo), 404 (admissão ou documento não existe neste escritório, ou documento de outra admissão), 409 (documento não está ENVIADO: `documento nao esta para conferir`; ou admissão COMPLETA ou CANCELADA: `admissao fechada`).

### 5.13 POST /admissoes/:id/documentos/:docId/ilegivel

- Papel: todos. Módulo: ADMISSAO. Corpo: vazio.
- Aceita documento ENVIADO ou APROVADO. Não aceita se a admissão está COMPLETA ou CANCELADA.
- Efeito: status ILEGIVEL; recalcula o estado (admissão volta para AGUARDANDO_CANDIDATO se o documento era obrigatório); audita `MARCOU_ILEGIVEL`.
- Sucesso: 200 com AdmissaoDetalheDto.
- Erros: 401, 403, 404, 409 (status do documento não permite; admissão COMPLETA ou CANCELADA; textos a definir).

### 5.14 GET /admissoes/:id/documentos/:docId/arquivo

- Papel: todos. Módulo: ADMISSAO.
- Sucesso: 200 com o arquivo em bytes. Cabeçalhos:
  - `Content-Type`: o mime guardado (PDF, JPEG ou PNG).
  - `Content-Disposition: attachment` (sem nome de arquivo do usuário; o nome devolvido é gerado pelo sistema, proposta).
  - `X-Content-Type-Options: nosniff`.
  - `Cache-Control: no-store`.
- Efeito: audita `LEU_DOCUMENTO`.
- Erros: 401, 403 (módulo), 404 (documento sem arquivo, ou documento/admissão de outro escritório ou de outra admissão).

### 5.15 POST /admissoes/:id/cancelar

- Papel: todos. Módulo: ADMISSAO. Corpo: vazio.
- Efeito: status CANCELADA; revoga todos os links ativos; audita `CANCELOU`.
- Sucesso: 200 com AdmissaoDetalheDto.
- Erros: 401, 403 (CSRF; módulo), 404, 409 (admissão já COMPLETA ou já CANCELADA; texto `admissao fechada` (proposta)).

## 6. Rotas públicas (candidato)

Sem cookie de acesso. Identidade vem só do link.

### 6.1 Cabeçalho e formato do token

- Token vai no cabeçalho `x-link-token`. Nunca na URL da API, nunca em log.
- Token: 43 caracteres base64url (256 bits). Só o hash SHA-256 (64 caracteres hex) fica no banco.
- Token ausente, vazio, malformado, de 10 KB ou com um caractere trocado: 404 com o corpo genérico (mesma resposta de qualquer link inválido).

### 6.2 Resposta genérica de link inválido

Para token ausente, malformado, inexistente, expirado, revogado, admissão CANCELADA ou módulo ADMISSAO desligado no escritório, a resposta é sempre:

- Status 404.
- Corpo (padrão do Nest): `{"statusCode":404,"message":"link invalido","error":"Not Found"}`.
- Mesmos cabeçalhos e mesmo tempo de resposta, sem indicar qual motivo.

### 6.3 Cabeçalhos de toda resposta pública

- `Cache-Control: no-store`
- `X-Robots-Tag: noindex`
- `Referrer-Policy: no-referrer`

Erros de limite (429) também levam os três.

### 6.4 GET /publico/admissao

- Cabeçalho: `x-link-token` (obrigatório).
- Sucesso: 200 com AdmissaoPublicaDto (3.5). Marca `usadoEm` do link na primeira vez.
- Erros: 404 genérico (6.2), 429 (limite de falhas de token por IP: 20 em 15 minutos, `Retry-After`).

### 6.5 PUT /publico/admissao/dados

- Cabeçalho: `x-link-token`. Corpo JSON:

| Campo | Tipo | Obrigatório | Limites | Exemplo |
|---|---|---|---|---|
| `cpf` | texto | sim | 11 dígitos após remover máscara e espaços; dígitos verificadores válidos | `"529.982.247-25"` |
| `rg` | texto | sim | 1 a 200 caracteres | `"12.345.678-9"` |
| `nascimento` | data `YYYY-MM-DD` | sim | data real e no passado | `"1990-05-17"` |
| `endereco` | texto | sim | 1 a 200 caracteres | `"Rua Exemplo, 100, Centro"` |
| `telefone` | texto | sim | 8 a 15 dígitos após normalizar | `"(11) 99999-0000"` |

- Sucesso: 200 com AdmissaoPublicaDto atualizado. CPF é gravado sem máscara.
- Efeito: grava os cinco campos cifrados; recalcula o estado da admissão (pode virar EM_CONFERENCIA). Sem auditoria com valor (auditoria com `usuarioId` nulo, `SALVOU_DADOS`).
- Erros:
  - 400: formato, campo extra, campo ausente.
  - 404: link inválido (6.2).
  - 409: `admissao fechada` (só admissão COMPLETA com link vigente). Admissão CANCELADA, link revogado ou expirado é 404 `link invalido` (cancelar revoga o link).
  - 422: `cpf invalido` (sem eco do valor); data de nascimento no futuro ou inexistente (texto a definir).
  - 429: limite de falhas de token (IP).

### 6.6 PUT /publico/admissao/documentos/:tipo

- Cabeçalho: `x-link-token`. Parâmetro de caminho: `tipo` (um dos 7 tipos do modelo da admissão).
- Corpo: `multipart/form-data`, campo `arquivo` com um único arquivo. Regras de 7.
- Sucesso: 200 com AdmissaoPublicaDto. O documento fica ENVIADO e aparece como `situacao: "ENVIADO"`.
- Efeito: grava o novo arquivo, marca o documento ENVIADO e apaga o arquivo anterior do mesmo documento, na mesma transação. Recalcula o estado. Audita `ENVIOU_DOCUMENTO` com `usuarioId` nulo.
- Erros:
  - 400: arquivo vazio (0 byte), ou campo `arquivo` ausente (texto a definir).
  - 404: link inválido (6.2); ou `tipo` fora do modelo da admissão (texto a definir; proposta: `link invalido` não é usado aqui, para não confundir com token).
  - 409: `admissao fechada` (admissão COMPLETA com link vigente; CANCELADA é 404 `link invalido`); ou documento já APROVADO (`documento ja aprovado`).
  - 413: arquivo acima de 5 MB (5.242.880 bytes).
  - 415: tipo não reconhecido pelo conteúdo (não é PDF, JPEG ou PNG).
  - 429: limite de envios por link (20 por hora) ou de falhas de token por IP.

## 7. Upload (regras)

- Limite: 5 MB (5.242.880 bytes). Acima disso: 413.
- Tipos aceitos: PDF, JPEG e PNG. O tipo vem dos bytes iniciais (assinatura), não da extensão nem do cabeçalho `Content-Type`. Um PNG com nome `.pdf` é aceito como PNG.
- Assinaturas: PDF começa com `%PDF-`; JPEG com `FF D8 FF`; PNG com `89 50 4E 47 0D 0A 1A 0A`.
- Nome do arquivo enviado pelo usuário nunca é guardado nem usado.
- Um documento por tipo por admissão. Reenvio troca o arquivo anterior.
- Armazenamento: o arquivo fica cifrado no banco (tabela `Arquivo`). Nenhuma rota devolve o conteúdo cifrado.
- Arquivo vazio: 400. Executável com extensão `.png`: 415.

## 8. Cabeçalhos das respostas do painel

- Respostas com dado pessoal: `Cache-Control: no-store` (proposta, como no R0 em sessão).
- Leitura de arquivo: os quatro cabeçalhos de 5.14.
- Helmet já está ativo no app (R0).

## 9. Erros comuns (resumo)

| Status | message | Origem |
|---|---|---|
| 400 | lista de textos (ValidationPipe) | corpo inválido |
| 401 | `Unauthorized` | sem cookie ou token inválido |
| 401 | `Credenciais invalidas` | login (R0) |
| 403 | `Requisicao recusada` | CSRF ou Origin |
| 403 | `Forbidden resource` | papel insuficiente (ex.: ANALISTA em PUT modelo) |
| 403 | `Modulo nao contratado` | módulo desligado |
| 404 | `nao encontrado` (proposta) | recurso não existe neste escritório |
| 404 | `link invalido` | link público inválido |
| 409 | `admissao fechada` | escrita pública em admissão fechada |
| 409 | textos a definir | estados de documento e admissão |
| 413 | Nest padrão (a confirmar) | upload acima de 5 MB ou JSON acima de 1 MB |
| 415 | `tipo de arquivo nao aceito` (proposta) | conteúdo fora de PDF, JPEG e PNG |
| 422 | `cpf invalido`, `cnpj invalido` | dígito verificador errado |
| 429 | `Muitas tentativas. Tente mais tarde.` + `Retry-After` | limites |

## 10. Decisões sobre as lacunas do plano (2026-12-01)

Decididas pelo agente principal como escolhas de implementação, sem mudar o que o dono aprovou. O dono corrige se discordar.

1. **Formato de erro:** vale o padrão do Nest já usado no R0, `{"statusCode":404,"message":"link invalido","error":"Not Found"}`. O que é fixo e testado é o `message` e o status; `message` do 409 público é `admissao fechada`.
2. **Textos de erro** propostos neste documento ficam como estão e viram contrato quando o código for escrito.
3. **Idioma:** mensagens do class-validator ficam como o R0 faz (padrão da biblioteca). O frontend mostra os próprios textos a partir do status e do campo, nunca o `message` cru.
4. **`POST /admissoes/:id/link`:** 201.
5. **Token, não URL:** a resposta traz `token` e `linkExpiraEm`; o frontend monta `/admissao/<token>`.
6. **`aberta`** = link vigente e admissão AGUARDANDO_CANDIDATO ou EM_CONFERENCIA.
7. **Dois envios simultâneos do mesmo tipo:** os dois recebem 200, em série (travados pela linha da admissão); vale o último e fica um só `Arquivo`.
8. **CSRF em rota pública:** as rotas `/publico/*` ficam isentas do `CsrfGuard` (não usam cookie para autenticar; o token é cabeçalho explícito, que o navegador não envia sozinho). Isso evita exigir `x-csrf-token` de um candidato que abre o link no mesmo navegador de um analista logado. Teste obrigatório na Task 5.
9. **`pendentes` e `paraConferir`:** números.
10. **Pessoa sem `empresaClienteId`:** segue o plano. A mesma pessoa pode ter admissões em empresas diferentes.
11. **Nome da policy:** `link_por_hash` (o design dizia `link_lookup`; vale o plano).
12. **`EXPORTADA`:** fora do R1 (R2).
13. **`GET /empresas/:id/modelo`:** todos os papéis.
14. **Quem conferiu:** o detalhe não mostra nem `conferidoEm` nem o nome de quem conferiu (os dois ficam no banco). Se a tela precisar, entram depois como campos novos.

## 11. Sequência de conferência

- Toda rota da tabela "Rotas" do plano aparece na seção 5 (painel) ou 6 (público).
- Toda ação de tela aponta para uma rota desta lista (ver `TELAS-R1.md`, seção "Ações").
