# Contrato: perfil contábil da empresa (item 17)

Data: 2026-12-09. Branch `feat/perfil-contabil`. Dono do campo: Conectores (item 17). A Task 13 da folha só lê.

> Perfil contábil = perfil fiscal da empresa (regime, FAP, faixas); o nome é histórico.
> Arquivo, rota e campos mantêm o nome original.

## Rota

`PUT /empresas/:id/perfil-contabil`. Só ADMIN (ANALISTA = 403). Módulo ADMISSAO (herdado do controller). CSRF e cookie de sessão como nas demais rotas de escrita.

## Corpo

Todos os campos são opcionais, mas o corpo precisa ter pelo menos um.

| Campo | Tipo | Regra |
|---|---|---|
| `regimeTributario` | texto | `SIMPLES` ou `OUTRO` |
| `grauRisco` | inteiro (número JSON) | 1 a 3 (RAT) |
| `fap` | número ou texto numérico | 0,5000 a 2,0000, no máximo 4 casas. Ex.: `"1.2345"` ou `1.2345` |
| `convencaoPadraoId` | uuid | convenção da MESMA empresa e do MESMO escritório |

- Campo ausente: mantém o valor atual.
- `null`: limpa o campo.
- Campo fora da lista: 400 (whitelist).

## Resposta (recibo)

200 com o perfil lido de volta do banco, dentro da mesma transação:

```json
{ "regimeTributario": "SIMPLES", "grauRisco": 2, "fap": "1.2345", "convencaoPadraoId": null }
```

`fap` volta como texto com 4 casas. Campo não preenchido volta `null`.

Formato do fap aceito e normalizado (testado): `"01.5"` vira `"1.5000"`; `"00.5"` vira `"0.5000"`; `"2"` vira `"2.0000"`; `1.2345` (número) vira `"1.2345"`. Recusados: 5 casas (`"1.23456"`), `"0.4999"`, `"2.0001"`, notação científica e texto não numérico.

## Erros

| Código | Quando |
|---|---|
| 400 | corpo vazio; campo fora da lista; valor fora da faixa ou formato |
| 401 | sem sessão |
| 403 | papel ANALISTA; CSRF ausente |
| 404 | empresa não existe no escritório do token (outro escritório também vê 404) |
| 422 `convencao invalida` | convenção de outra empresa ou de outro escritório |

## Comportamento

- Trava: `SELECT ... FOR NO KEY UPDATE` na empresa. Dois PUTs simultâneos terminam com um dos dois conjuntos inteiro, nunca misturado.
- Sem mudança de valor: não grava e não audita; devolve o estado atual.
- Identidade (escritório e usuário) vem sempre do token.

## Auditoria

Grava uma linha com `acao = ALTEROU` e `alvo = EmpresaCliente:<id>`, na mesma transação.

**Não grava valor anterior nem novo.** O `AuditoriaService` do repo proíbe gravar valor de campo. O item 17 do plano pedia valor anterior e novo. Essa diferença é decisão aberta do dono (ver `docs/REVISAO-CONECTORES-17.md`).

## GET /empresas/:id

Passa a incluir `perfilContabil` com os quatro campos (nulos se não preenchidos). A listagem `GET /empresas` não muda.

## Banco e grants

- Migration `20261214100000_empresa_perfil_contabil`: colunas nullable, CHECK de faixa e regime, FK composta `(convencaoPadraoId, escritorioId) -> ConvencaoFolha(id, escritorioId)` com RESTRICT.
- `GRANT UPDATE` só em `regimeTributario`, `grauRisco`, `fap` e `convencaoPadraoId`. Nome e demais colunas seguem sem UPDATE para o papel do app. O teste de grants confere a lista.
- RLS da tabela não mudou.

## Gravação

- Grava só os campos que mudaram (diff lido sob lock). Dois PUTs com campos disjuntos ficam ambos gravados.
- A regra `fap invalido` da normalização não é alcançável pela API: o DTO recusa o mesmo formato antes do service (teste de invariante no spec de DTO).

## Rollback manual

Testado em banco descartável (2026-12-09). Ordem: apagar a linha da migration, dropar constraints, dropar colunas (o GRANT vai junto). Reverter os commits com commit novo, sem reset.

```sql
ALTER TABLE "EmpresaCliente" DROP CONSTRAINT "EmpresaCliente_convencaoPadraoId_escritorioId_fkey";
ALTER TABLE "EmpresaCliente" DROP CONSTRAINT "EmpresaCliente_fap_check";
ALTER TABLE "EmpresaCliente" DROP CONSTRAINT "EmpresaCliente_grauRisco_check";
ALTER TABLE "EmpresaCliente" DROP CONSTRAINT "EmpresaCliente_regimeTributario_check";
ALTER TABLE "EmpresaCliente" DROP COLUMN "convencaoPadraoId", DROP COLUMN "fap", DROP COLUMN "grauRisco", DROP COLUMN "regimeTributario";
DELETE FROM _prisma_migrations WHERE migration_name = '20261214100000_empresa_perfil_contabil';
```

Depois do rollback: remover `schema.prisma` dos quatro campos e do back-relation `empresasComPadrao` em `ConvencaoFolha`, e remover a pasta da migration. Dados de perfil gravados são perdidos: fazer backup antes em produção.

## Fora deste item

- Jornada padrão (horas mensais e escala): entra depois do item 14 (vigência).
- Sindicato por texto: fica com a convenção (`convencaoPadraoId`).
- Valores anteriores e novos na auditoria: aguardando decisão do dono.
