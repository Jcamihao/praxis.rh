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
| `PATCH /pessoas/:id` | `{ nome?, cpf?, rg?, nascimento?, endereco?, telefone? }` (ao menos um; `null` explicito limpa o campo salvo, menos em `nome`, que e 400) | 200 detalhe; reaproveitar a validação dos campos que a rota pública do candidato já usa |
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

## Decisoes do dev

Registro do que foi decidido ao implementar (backend, fatia PESSOAS). Onde o texto acima e mais geral, vale esta secao.

1. **Grant de nome na Pessoa.** O PATCH de cadastro corrige o nome, entao `praxis_rh_app` ganhou UPDATE em `Pessoa.nome` (grant aditivo na migration `20261205100000_vinculo`). Continua sem DELETE e sem UPDATE em `escritorioId`.
2. **Auditoria.** Nao havia acao de leitura de dado pessoal: entrou `LEU` (em `ACOES`) e o recurso `Vinculo`. A acao `LEU_DOCUMENTO` continua separada, para documento.
3. **Situacao da pessoa no filtro.** `ATIVO` = tem ao menos um vinculo ativo (no escopo da empresa, se informada). `DESLIGADO` = tem vinculo e nenhum ativo. `TODOS` (padrao) = sem filtro; com `empresaClienteId`, quem tem vinculo naquela empresa. Pessoa sem vinculo so aparece em `TODOS`.
4. **Teto da listagem.** `GET /pessoas` le as 500 mais recentes (apos o filtro de situacao e empresa, no banco), decifra o nome, filtra pela busca e ordena. O `total` conta so o que coube nessas 500. Sem campo extra de truncamento (mantido o formato `{ itens, total, pagina }`). Limite herdado da cifra: pessoa mais antiga que a janela nao aparece na busca por nome.
5. **Codigos de erro.** Formato de data e de campo: 400. Data impossivel, CPF com digito errado (regra do candidato) e nascimento futuro: 422. `dataDesligamento` antes de `dataAdmissao`: 422. Vinculo ativo repetido na mesma empresa (criar ou reativar): 409 com texto fixo. Admissao ja vinculada: 409 `admissao ja tem vinculo`. Admissao de outra pessoa ou empresa: 422. Admissao, pessoa, empresa ou vinculo de outro escritorio: 404 generico.
6. **Detalhe e PATCH.** `GET /pessoas/:id` grava `LEU`. O PATCH devolve o mesmo detalhe (com dados decifrados) e grava so `ALTEROU`, sem `LEU`. O PATCH repetido com o mesmo corpo devolve o mesmo resultado (testado).
7. **Indice parcial fora do Prisma.** O indice unico parcial de vinculo ativo (`WHERE dataDesligamento IS NULL`) e o CHECK de datas existem so na migration. Um `prisma migrate dev` futuro pode tentar remover o indice como drift: nao aceitar essa remocao.
8. **Limpeza de teste.** `test/acesso-owner.ts` apaga `Vinculo` antes de admissao, usuario, pessoa e empresa.
9. **`null` limpa dado pessoal (2026-12-07, pedido do front atendido).** No `PATCH /pessoas/:id`, `null` explicito em `cpf`, `rg`, `nascimento`, `endereco` ou `telefone` grava `null` na coluna cifrada (campo fica "Não informado"). String vazia continua 400: limpar e so com `null`. `nome` nunca limpa: `nome: null` e 400 (o DTO recusa, e o service reconfere antes de gravar). O PUT do candidato nao manda `null`, contracto dele inalterado. O front passou a enviar `null` quando o usuario esvazia um campo (specs em `pessoas`).

## Decisao aberta do dono (achada na revisao, 2026-12-05)

"ATIVO" na leitura inclui vinculo com `dataDesligamento` hoje ou futura, mas o indice unico parcial e o 409 so olham `dataDesligamento IS NULL`. Pessoa com desligamento agendado que ganha novo vinculo na mesma empresa aparece com dois vinculos ATIVOS na leitura. Seguimos o contrato; o dono decide se o desligamento agendado libera um novo vinculo (exigiria nova migration).


## 5. Alteração contratual como evento (item 14 dos conectores)

**Campos com histórico:** `cargo`, `area` e `gestorVinculoId`. Cada campo **realmente alterado** grava uma linha em `VinculoAlteracao` (`campo` CARGO, AREA ou GESTOR; `valorAnterior`; `valorNovo`; `vigenteDesde`; `criadoPorId`; `criadoEm`). No gestor, o valor é o id do vínculo gestor. `dataDesligamento` **não** vira evento.

**Sem backfill:** vínculo antigo não tem evento. Para ele, o valor em qualquer data é o valor atual.

**Regras do PATCH `/vinculos/:id`:**
- Valor igual ao atual: sem evento e sem erro. A auditoria `ALTEROU` segue como antes.
- `vigenteDesde` (AAAA-MM-DD, opcional). Padrão: hoje em America/Sao_Paulo.
- Data inválida no calendário (ex.: 2026-02-30): 400 `vigenteDesde invalido`.
- Só para quem gera evento, valem as checagens abaixo:
  - Futura: 400 `vigenteDesde no futuro`.
  - Anterior à `dataAdmissao`: 400 `vigenteDesde anterior a dataAdmissao`.
  - Anterior à última `vigenteDesde` do **mesmo campo**: 422 `vigencia anterior a ultima alteracao`.
  - Posterior ao `dataDesligamento`: 400 `vigencia posterior ao desligamento`.
  - Sem inserção retroativa nesta versão.
- Atomicidade: UPDATE do vínculo, eventos e auditoria na mesma transação. Falha em qualquer parte desfaz tudo.
- Concorrência: o vínculo é travado com `SELECT ... FOR NO KEY UPDATE` antes da leitura. A ordem dos eventos (`sequencia`, identidade do banco) é atribuída dentro do lock.

**Recibo do PATCH:** o vínculo relido e, em `alteracoes`, os eventos gravados nesta chamada (`[]` se nada mudou). Campo novo e aditivo: os campos antigos continuam iguais.

**Leitura:**
- `GET /vinculos/:id/historico`: lista ordenada por `vigenteDesde` e `sequencia`, com no máximo 500 eventos (ver limitações). Campos: `id`, `campo`, `valorAnterior`, `valorNovo`, `vigenteDesde`, `criadoEm` (ISO).
- `GET /vinculos/:id/na-data?data=AAAA-MM-DD`: `{ data, cargo, area, gestorVinculoId }` naquela data.
  - Data inválida: 400 `data invalido`.
  - Data anterior à admissão: 400 `data anterior a admissao`. Escolhido 400, não 404.
- Vínculo de outro escritório ou inexistente: 404 nos dois GET e no PATCH.
- Papel: módulo PESSOAS, sem restrição de papel (igual ao PATCH atual). Escopo de gestor não existe no repo; não foi criado.
- Cada rota de leitura roda em `tenant.run`; a regra de valor na data fica em `src/comum/vigencia.ts` (`valorNaData`, campo-agnóstica).

**Banco (migration `20261214110000_vinculo_alteracao`):**
- `sequencia` BIGINT `GENERATED ALWAYS AS IDENTITY` (ordem de gravação, única); `criadoEm` TIMESTAMP(3), como o resto do repo.
- RLS ENABLE + FORCE e policy `tenant_isolation`.
- FK composta `(vinculoId, escritorioId)` para `Vinculo` e `(criadoPorId, escritorioId)` para `Usuario`.
- CHECK de `campo` em CARGO, AREA, GESTOR.
- **Grants do papel `praxis_rh_app`: só SELECT e INSERT.** Sem UPDATE e sem DELETE (histórico imutável; testado no grants e no e2e).

**Fora deste item (pendências):**
- Jornada (`JornadaVinculo`): entra depois, reusando `valorNaData`.
- Retroatividade (evento no passado com recálculo): não.
- Backfill de vínculos existentes: não.

**Limitações aceitas (não corrigir sem pedido):**
- Ciclo de gestor concorrente: duas alterações de gestor simultâneas, em vínculos diferentes, podem fechar um ciclo de gestores. Risco pré-existente, não introduzido por este item. Aceito e registrado.
- `cargo` e `area` são comparados exatamente: `analista` e `Analista` geram evento. Espaços nas pontas são aparados antes (DTO), então não geram evento. Comportamento aceito.
- Histórico (`GET /historico`) devolve no máximo 500 eventos por vínculo. O `na-data` lê o histórico inteiro, sem limite, porque um corte mudaria o valor da data.

## 6. Documentos que vencem (item 13 dos conectores)

**Dado:** `DocumentoEnviado.validade` (DATE, nulo). Vale só para o documento da admissão. Documento avulso da pessoa (ASO periódico, CNH) fica fora deste item (decisão D1, aceita pelo dono). Migration `20261214120000_documento_validade`.

**Grants:** `GRANT UPDATE ("validade")` só nessa coluna. Os demais grants de `DocumentoEnviado` não mudam. RLS não muda. `grants.e2e-spec.ts` confere a lista de colunas com UPDATE.

**Conferência define a validade** (`POST /admissoes/:id/documentos/:docId/aprovar` e `/ilegivel`):
- Corpo opcional: `{ "validade": "AAAA-MM-DD" }`. Ausente = não altera. `null` = limpa.
- Regras (`src/documentos/validade.ts`, função pura):
  - Dia civil real, senão 400 `validade invalida`.
  - Não antes do dia do envio (dia em America/Sao_Paulo), senão 400 `validade anterior ao envio`.
  - No máximo 20 anos a partir de hoje (São Paulo), senão 400 `validade alem de 20 anos`.
  - Documento sem arquivo, senão 422 `documento sem arquivo`. Vale também para `null`.
- Gravação na mesma transação da conferência, sob o lock `FOR NO KEY UPDATE` da admissão. Falha em qualquer parte desfaz tudo.
- Auditoria: `ALTEROU` em `Admissao`, sem valor de campo (além do `APROVOU` ou `MARCOU_ILEGIVEL`).
- **Recibo:** a resposta é o detalhe da admissão relido na transação. Cada documento traz `validade` (AAAA-MM-DD ou null). Campo aditivo.
- Mudança de comportamento aceita: as rotas `aprovar` e `ilegivel` passaram a aceitar corpo opcional. Sem corpo, a resposta não muda.

**Rota propria de validade (rodada 2, decisao A do dono):** `PATCH /admissoes/:id/documentos/:docId/validade`
- Corpo: `{ "validade": "AAAA-MM-DD" | null }`. A chave `validade` e obrigatoria (ausente = 400). `null` limpa. Campo extra = 400.
- Papeis ADMIN e ANALISTA, modulo ADMISSAO. Resposta `no-store`. Rota declarada com PATCH, sem colisao com `:id`.
- Vale em qualquer estado da admissao, exceto CANCELADA (409 `admissao cancelada`). COMPLETA e EXPORTADA aceitam.
- O documento precisa estar APROVADO (422 `documento nao aprovado`) e ter arquivo (422 `documento sem arquivo`).
- Regras puras de validade (400). Lock `FOR NO KEY UPDATE` na admissao, na mesma transacao do UPDATE.
- Nao muda status do documento, estado da admissao, `conferidoPor` nem `conferidoEm`. Nao chama `recalcularEstado`.
- Valor igual ao atual: sem UPDATE e sem auditoria. Devolve o recibo atual.
- Auditoria `ALTEROU` em `Admissao` (sem valor de campo). `DocumentoEnviado` não está no conjunto fechado RECURSOS; criar recurso é decisão do dono (pendência).
- Recibo: `{ documentoId, tipo, validade, diasRestantes, situacao }`. Validade relida do banco; `null` quando nao ha validade.
- 404 para documento de outra admissao ou de outro escritorio.

**Reenvio zera a validade:** o reenvio do candidato (`PUT /publico/admissao/documentos/:tipo`, `DocumentosService.substituir`) grava `validade: null`. Quem confere de novo define a validade do arquivo novo.

**So APROVADO entra:** lista e contagem do perfil consideram so `status = APROVADO`. ENVIADO, ILEGIVEL e PENDENTE ficam fora, mesmo com validade gravada.

**Ordem das guardas:** a validade (400 de formato, data, prazo) vem antes do 409 de status. Documento APROVADO com validade invalida = 400, nao 409. Conferencia (aprovar/ilegivel) continua 409 em COMPLETA, EXPORTADA e CANCELADA; so a rota de validade aceita COMPLETA e EXPORTADA.

**Lista:** `GET /pessoas/vencendo?dias=N`
- `N` é inteiro de 1 a 365. Padrão 30. Fora disso, ou texto, decimal ou vazio: 400 `dias invalido`.
- Papéis: ADMIN e ANALISTA, módulo PESSOAS. Resposta `no-store`.
- Rota fixa, declarada antes de `:id` (senão `vencendo` cairia no ParseUUIDPipe).
- Entra: documento com validade `<= hoje + N`, de vínculo ativo (`dataDesligamento` nula ou hoje/futura, regra de `src/pessoas/regras.ts`) e com status APROVADO.
- **Vencidos entram** (validade anterior a hoje). Decisão D2 registrada abaixo: a confirmar pelo dono.
- Ordem: validade crescente, depois id. Teto de 200 itens. `total` é a contagem real e `truncado` diz se houve corte.
- Resposta: `{ dias, total, truncado, itens }`. Cada item: `vinculoId`, `pessoaId`, `pessoaNome`, `empresaClienteId`, `empresaNome`, `documentoId`, `tipo`, `validade`, `diasRestantes`, `situacao` (`VENCIDO` se menor que 0, `VENCE_HOJE` se 0, `A_VENCER` se maior que 0).
- Documento de admissao sem vinculo nao entra (intencional: so vinculo ativo conta).
- **Sem CPF, e-mail nem telefone.** Só ids, nome, tipo e datas.
- `diasRestantes` é calculado em America/Sao_Paulo, em dias civis.

**Perfil:** `GET /pessoas/:id` ganha `documentosVencimento: { vencidos, aVencer30 }`. Campo aditivo, que muda a forma de resposta.
- `vencidos`: validade anterior a hoje.
- `aVencer30`: validade de hoje até hoje + 30 (inclui vence hoje).
- Só documentos dos vínculos ativos da pessoa e APROVADOS. A contagem de uma pessoa nao soma a de outra (teste e2e).

**Erros (resumo):** `validade invalida`, `validade anterior ao envio`, `validade alem de 20 anos`, `dias invalido` (400); `documento sem arquivo`, `documento nao aprovado` (422); `admissao cancelada` (409, so na rota de validade).

**Decisões para o dono (registradas, a confirmar):**
- D2: vencidos entram na lista (são o mais urgente). Se o dono não quiser, a mudança é um filtro no service.
- D3: `aVencer30` inclui o que vence hoje.
- D4: documento ILEGIVEL também aceita validade na conferência (a rota é a mesma). Sem ação nova na auditoria. A rota PATCH nova recusa ILEGIVEL com 422 (`documento nao aprovado`). Inofensivo pelos filtros: reenvio zera a validade e lista/perfil só contam APROVADO. Decisão do dono pendente.

**Fora deste item:** documento avulso da pessoa; motor de pendências (item 18), que deve consumir `DocumentosVencendoService.listar`.

**Drift conhecido:** o índice `DocumentoEnviado_validade_parcial_idx` é parcial (WHERE). O Prisma não declara, então `prisma migrate diff` propõe DROP. Mantido de propósito (ver HANDOFF).

**Limitações aceitas:**
- Documento aprovado antes da migration fica sem validade. Preenche-se pela rota de validade (admissão COMPLETA ou EXPORTADA aceita).
- Erro de digitação em validade: corrige-se pela rota de validade (documento APROVADO). Documento reenviado perde a validade e precisa de nova conferência.
- Teto de 200 itens na lista; `total` mostra o real.

## 7. Estabilidade de maternidade (item 9 dos conectores)

Status: decisao D2 do dono, **a validar com contador ou juridico**. Sem data de parto no sistema: o marco e o fim da licenca registrada.

**Regra.** Licenca registrada de maternidade (Ausencia com `tipo = LICENCA` e `especie = MATERNIDADE`, situacao `PREVISTA` ou `REGISTRADA`) abre a janela `[inicio da licenca, fim da licenca + 5 meses]`, inclusive nas duas pontas. Fim + 5 meses com clamp no ultimo dia do mes (31/ago + 5 = 31/jan; 30/set + 5 = 28/fev). A janela e calculada na leitura: nada e gravado para dessincronizar. Licenca cancelada ou removida = janela some. Pedido pendente (`PEDIDA`) e recusado nao contam. Varias licencas: a data cai em qualquer janela.

**Bloqueio.** `PATCH /vinculos/:id` com `dataDesligamento` nao nula, na primeira vez ou mudando a data ja gravada, dentro de uma janela = **422** `{ statusCode: 422, message: 'vinculo em estabilidade de maternidade', estabilidadeAte: 'AAAA-MM-DD' }`. Repetir a data ja gravada nao reavalia. Limpar `dataDesligamento` (null = reabrir) nunca e bloqueado. Mudar so o cargo, area ou gestor nunca e bloqueado. Corpo com cargo e desligamento na janela: 422 e nada e gravado (nem evento de cargo).

**Bypass (justa causa).** Corpo aceita `justaCausa: true` e `motivoJustaCausa` (texto, aparado, 10 a 500 caracteres por ponto de codigo).
- Desligamento dentro da janela, `justaCausa === true` e motivo valido: grava a excecao na MESMA transacao do desligamento.
- Dentro da janela, `justaCausa === true` sem motivo valido: 422 `motivo da justa causa obrigatorio`.
- Fora da janela, `justaCausa` e `motivoJustaCausa` sao aceitos e ignorados (motivo nao e validado e nada e gravado).
- `motivoJustaCausa` sem `justaCausa: true` = 400 `motivo sem justa causa` (valendo fora da janela tambem).

**Recibo.** O PATCH devolve, quando o bypass foi usado, `excecao: { id, tipo: 'ESTABILIDADE_MATERNIDADE', janelaFim }`. Nunca devolve o motivo. Sem bypass, a chave `excecao` nao existe.

**Excecao (`DesligamentoExcecao`).** Registro imutavel. Colunas: `id`, `escritorioId`, `vinculoId` (FK composta), `tipo` (CHECK, so `ESTABILIDADE_MATERNIDADE`), `motivo` (CIFRADO, AAD `aadDe('DesligamentoExcecao','motivo',id,escritorioId)`, id gerado antes de cifrar), `dataDesligamento`, `janelaFim`, `criadoPorId` (FK composta), `criadoEm`. RLS igual ao padrao do repo. Grant so `SELECT` e `INSERT` para `praxis_rh_app`.

**Auditoria.** Acao nova `EXCECAO` sobre `Vinculo` (alvo `Vinculo:<id>`), gravada na mesma transacao. Sem valor de campo e sem motivo. O PATCH continua gravando `ALTEROU`.

**Leituras.**
- `GET /vinculos/:id/estabilidade` → `{ emEstabilidade: boolean, janelas: [{ inicio, fim, estabilidadeAte }] }`. `inicio` e `fim` sao as datas da licenca; `estabilidadeAte` e o ultimo dia da janela. `emEstabilidade` usa o dia de hoje em Sao Paulo. NAO audita `LEU`: a resposta indica licenca de maternidade (dado derivado de saude). Ressalva LGPD registrada; o dono decide depois.
- `GET /vinculos/:id/excecoes` → lista das excecoes do vinculo, com `motivo` DECIFRADO. Papeis ADMIN e ANALISTA (`@Papeis` explicito, mesmo no PATCH e no GET de estabilidade). Audita `LEU` sobre `Vinculo:<id>` antes de devolver, so quando a lista nao esta vazia, sem valor de campo; falha da trilha = nenhuma resposta (fail-closed). Linha com motivo ilegivel: `motivo: null`, `ilegivel: true`, aviso de log sem dado pessoal, o resto da lista segue. Decisao do dono pendente: quem le o motivo (hoje ADMIN e ANALISTA).
- Vinculo de outro escritorio ou inexistente: 404 generico nas duas rotas.
- `Cache-Control: no-store` nas duas.

**Limitacoes aceitas (nao redescobrir).**
- Corrida: licenca registrada entre a leitura da janela e o desligamento concorrente. O desligamento trava o vinculo (`FOR NO KEY UPDATE`), mas a Ausencia nao e travada. Aceito nesta versao.
- Gravidez sem licenca registrada NAO e coberta. O sistema nao tem data de parto.
- Licenca de maternidade cadastrada como outro tipo ou especie NAO conta (so `LICENCA` + `MATERNIDADE`).
- Regra legal exata (inicio na confirmacao da gravidez, fim 5 meses apos o parto): a validar com contador ou juridico.
- Dados legados: a migration `20261213110000_ausencia_especie_cifrada` NAO cifra linhas existentes. Linha de `Ausencia.especie` em texto claro faz a decifragem falhar, e o PATCH de `dataDesligamento` de QUALQUER vinculo com essa licenca vira 500 (fail-closed). A cifra real comeca com `v1.` (formato `v1.<kid>.<iv>.<tag>.<ct>`). Antes de levar a ambiente com dados, rodar `SELECT count(*) FROM "Ausencia" WHERE especie IS NOT NULL AND especie NOT LIKE 'v1.%';` e exigir 0. Dono diz que nao ha producao.
- GET /vinculos/:id/estabilidade sem LEU: decisao do dono pendente (dado de saude inferivel: a resposta revela licenca de maternidade).
- Especie da licenca e CIFRADA (AAD da propria linha). O filtro roda em SQL por `tipo` e `situacao`; a especie e decifrada no app. Falha de decifragem = erro 500 (fail-closed), nunca 'sem janela'.

**Grants e migration.** Migration `20261215170000_desligamento_excecao`. O papel `praxis_rh_app` nao tem UPDATE nem DELETE em `DesligamentoExcecao` (verificado no e2e).
