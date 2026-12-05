# Contrato de Pessoas (backend)

Fatia pedida pelo dono em 2026-12-05. Só backend. Hoje `Pessoa` é só o candidato da admissão (dados cifrados, criada pela admissão). O módulo Pessoas passa a ser o cadastro de quem trabalha na empresa-cliente: consultar, corrigir e manter o vínculo de trabalho. É base de Férias/Ausências.

## 1. Modelo

- `Pessoa` já existe (nome, cpf, rg, nascimento, endereco, telefone, todos cifrados). Não muda de forma.
- Nova tabela `Vinculo`: `id`, `escritorioId` (RLS ENABLE+FORCE), `pessoaId` e `empresaClienteId` (FKs compostas com escritorioId), `cargo` (1 a 120, texto), `dataAdmissao` (@db.Date), `dataDesligamento` (@db.Date, nulo), `admissaoId` opcional (FK composta, único: uma admissão gera no máximo um vínculo), `criadoPorId`, `criadoEm`. Situação derivada: ATIVO se `dataDesligamento` nulo ou futuro/hoje, senão DESLIGADO (dia civil de São Paulo). Constraint: `dataDesligamento >= dataAdmissao`. Uma pessoa pode ter vários vínculos, mas só um ATIVO por empresa-cliente (índice único parcial em `(escritorioId, pessoaId, empresaClienteId)` onde `dataDesligamento` é nulo).
- Grants mínimos ao `praxis_rh_app`; UPDATE só em `cargo, dataDesligamento`.

## 2. Rotas (módulo `PESSOAS` via `@RequerModulo`, que já cobre `POST /pessoas` e `POST /pessoas/buscar`; ADMIN e ANALISTA; `no-store`)

| Rota | Corpo / query | Resposta |
|---|---|---|
| `GET /pessoas` | `busca?` (nome, sem acento e sem caixa, mesmo teto de 500 varridos da busca atual), `situacao?=ATIVO\|DESLIGADO\|TODOS` (padrão TODOS), `empresaClienteId?`, `pagina?` | 200 `{ itens, total, pagina }`, 50 por página, ordem por nome |
| `GET /pessoas/:id` | — | 200 detalhe: dados decifrados, `vinculos[]`, `admissoes[]` (id, cargo, status, dataInicio) |
| `PATCH /pessoas/:id` | `{ nome?, cpf?, rg?, nascimento?, endereco?, telefone? }` (ao menos um) | 200 detalhe; reaproveitar a validação dos campos que a rota pública do candidato já usa |
| `POST /pessoas/:id/vinculos` | `{ empresaClienteId, cargo, dataAdmissao, admissaoId? }` | 201 vínculo; `admissaoId` tem de ser do escritório, da mesma pessoa e da mesma empresa |
| `PATCH /vinculos/:id` | `{ cargo?, dataDesligamento?: "AAAA-MM-DD"\|null }` | 200 vínculo |

`GET /pessoas` e `GET /pessoas/:id` declarados antes de qualquer rota com parâmetro dinâmico que colida.

## 3. Segurança

- Leitura de dado pessoal (`GET /pessoas/:id`) grava auditoria `LEU` (ou a ação equivalente que já exista) na mesma transação; a lista não decifra nada além do nome.
- Escrita grava auditoria sem dado pessoal. CPF e demais campos nunca em log, erro ou auditoria.
- 404 genérico para id de outro escritório; 409 para segundo vínculo ativo na mesma empresa, com texto fixo.
- Isolamento entre escritórios provado por e2e e por teste de catálogo de RLS.

## 4. Decisões minhas para o dono revisar

1. O vínculo é manual (criado pelo analista), mesmo que venha de uma admissão exportada; sem automação.
2. Um ativo por pessoa por empresa; a mesma pessoa pode ter vínculo em empresas diferentes.
3. Sem demissão com motivo, sem salário e sem dado de folha (isso é o módulo Folha, depois).
4. Busca por nome só em memória, com teto de 500 (limite herdado da cifra).
5. Sem exclusão de pessoa (LGPD de eliminação fica para decisão do dono).
