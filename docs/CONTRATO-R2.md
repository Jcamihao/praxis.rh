# Contrato R2: exportação CSV de admissão

Atualizado em 2026-12-03. Base: `docs/CONTRATO-R1.md`. Este documento só traz o que o R2 acrescenta ou muda.

## 1. Rota

`POST /admissoes/:id/exportar`

- Corpo: nenhum. Não enviar `Content-Type` de corpo.
- Cabeçalhos: cookie de sessão, `Origin` permitida e `x-csrf-token` (regra de escrita do R1).
- Permissão: `ADMIN` ou `ANALISTA`, com o módulo `ADMISSAO` ligado no escritório.
- `:id`: UUID da admissão. Id fora do formato UUID devolve 400.
- Identidade: escritório e usuário vêm só do token. Nada do corpo ou da URL define escritório.

## 2. Respostas

| Status | Quando | Corpo (`message` exato) |
|---|---|---|
| 200 | Admissão `COMPLETA` (primeira vez, vira `EXPORTADA`) ou `EXPORTADA` (baixar de novo) | CSV em binário, ver seção 3 |
| 400 | `:id` não é UUID | `Validation failed (uuid is expected)` |
| 401 | Sem sessão válida | padrão do Nest (`Unauthorized`) |
| 403 | Escritório sem o módulo `ADMISSAO` | `Modulo nao contratado` |
| 404 | Admissão inexistente ou de outro escritório | `nao encontrado` |
| 409 | Admissão em `AGUARDANDO_CANDIDATO`, `EM_CONFERENCIA` ou `CANCELADA` | `admissao nao esta completa` |
| 429 | Mais de 30 exportações por hora pelo mesmo usuário | `Muitas tentativas. Tente mais tarde.` + cabeçalho `Retry-After` (segundos) |
| 500 | Falha ao gravar a auditoria (ou outra falha de banco) | sem CSV; nada é marcado; a admissão continua `COMPLETA` |

Em 404 e 409 a mensagem é fixa. Nenhum valor de campo da pessoa aparece em erro.

Cota: 200, 404, 409 e 500 gastam a cota de exportação (ver §8). 400, 401 e 403 não gastam.

## 3. Sucesso (200)

- Corpo: CSV com BOM UTF-8 (`U+FEFF`), linhas terminadas em CRLF (`\r\n`).
- Cabeçalho fixo: `empresa,nome,cpf,rg,nascimento,endereco,telefone,cargo,dataInicio`.
- Uma linha por exportação, com os dados do candidato. CPF e telefone saem só com dígitos. Datas em `AAAA-MM-DD`, sem conversão de fuso.
- Escape RFC 4180: campo com vírgula, aspas ou quebra de linha vai entre aspas, com aspas duplicadas.
- Proteção contra fórmula: campo que começa com `=`, `+`, `-`, `@`, tabulação ou CR recebe `'` na frente.
- Campo vazio sai como célula vazia.
- Cabeçalhos:
  - `Content-Type: text/csv; charset=utf-8`
  - `Content-Disposition: attachment; filename="admissao-<id>.csv"`
  - `Cache-Control: no-store`
  - `X-Content-Type-Options: nosniff`

## 4. Estado EXPORTADA

- Só `COMPLETA` vira `EXPORTADA`. A marca grava `exportadoEm` e `exportadoPorId` (usuário do token) na mesma transação da auditoria.
- Duas exportações simultâneas da mesma `COMPLETA`: a trava de linha serializa. Uma faz a transição; a outra recebe o mesmo CSV, sem nova marca.
- Baixar de novo não muda `exportadoEm` nem `exportadoPorId`. Cada download grava um registro `EXPOROU`.
- `EXPORTADA` é estado final (`ESTADOS_FINAIS`). Fecha:
  - conferência (aprovar, marcar ilegível, cancelar): 409 `admissao fechada`;
  - gerar novo link: 409 `admissao fechada`;
  - escrita de dados pelo candidato: 409 `admissao fechada`;
  - link do candidato: `GET /publico/admissao` devolve `aberta: false`; a leitura continua válida.
- `COMPLETA` e `CANCELADA` seguem como no R1.

## 5. Detalhe da admissão (`GET /admissoes/:id`)

Dois campos novos em `AdmissaoDetalheDto`:

- `linksGerados: number`: total de links da admissão, inclusive revogados e expirados.
- `exportadoEm: string | null`: data ISO 8601 (UTC) da primeira exportação; `null` antes dela.

Não são expostos `exportadoPorId` nem o nome de quem exportou.

## 6. Listagem

`GET /admissoes?status=EXPORTADA` devolve só admissões `EXPORTADA`. O filtro já existia para os outros status.

## 7. Aviso de dado em claro

O CSV traz CPF, RG, data de nascimento, endereço e telefone em texto claro. O arquivo sai só para quem tem a permissão acima. O front deve avisar antes do primeiro download (ver `docs/TELAS-R2.md`). A resposta não é cacheada (`Cache-Control: no-store`).

## 8. Limite de exportação

- 30 tentativas por hora por usuário que chegam ao serviço de exportação. Contam 200, 404, 409 e 500, porque a contagem acontece antes de tocar no banco. 400, 401 e 403 não contam.
- O contador fica em memória do processo: reinicia com o app e não é compartilhado entre instâncias. Aceito para o R2; registrar em `docs/HANDOFF.md` na etapa de fechamento.

## 9. Auditoria

Ação `EXPOROU`, recurso `Admissao`, alvo `Admissao:<id>`, usuário do token. Só ids e constantes, nunca valor de campo.
