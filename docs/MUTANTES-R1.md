# Mutantes do R1

Registro dos mutantes do R1 em 2026-12-01. Mutante = versão errada proposital do código de produção;
o teste que a deixa passar é uma lacuna. Fontes: registros por task da sessão anterior (agregados no
`docs/HANDOFF.md`; os arquivos por task foram perdidos junto da scratchpad) e a rodada da Task 7,
esta sim detalhada, rodados pelo agente principal e pelo revisor (Sonnet 5.5) sobre a extração do
`ConferenciaService`.

## Por task (Tasks 2 a 6, registrados na sessão anterior)

Números conferidos pela revisão Sonnet da época; o detalhe mutante-a-mutante não sobreviveu à
sessão, só o agregado. Nenhum sobrevivente ficou sem matador ou sem justificativa de equivalência.

| Task | Escopo | Mutantes | Mortos | Equivalentes justificados |
| --- | --- | --- | --- | --- |
| 2 | Empresas-cliente e modelos (RLS, grants, lock do PUT) | 14 | 14 | 0 |
| 3 ★ | Pessoa com dados cifrados (AAD por coluna, busca com teto) | 25 | 25 | 0 |
| 4 | Admissão, instantâneo do modelo, link por hash, status | 21 | 21 | 0 |
| 5 ★ | Rotas públicas, upload, limites por IP e por link | 41 | 38 | 3 (documentados na época: `WITH CHECK` omitido, `NULLIF`, triagem idêntica ao guard) |
| 6 | Aprovar, ilegível, ler arquivo, cancelar, recalcular | 17 | 17 | 0 |

★: task com item de segurança (revisor obrigatório).

## Task 7: extração do `ConferenciaService` (detalhado)

O código extraído é o mesmo do `HEAD` em nova classe. Os mutantes abaixo atacam a extração e o
serviço novo. Unit = `conferencia.service.spec.ts`; e2e = `conferencia.e2e-spec.ts`.

### Mortos no unitário (de primeira)

| Mutante | O que erra | Mata |
| --- | --- | --- |
| M1 | guarda `ESTADOS_FINAIS` removida (admissão fechada passa) | 6 testes (409 COMPLETA/CANCELADA) |
| M3 | guarda de origem (`origens.includes`) removida | `documento PENDENTE: 409` (mascarado pelo `updateMany`, o unit ainda pega) |
| M4 | ação de auditoria sempre `APROVOU` | `audita MARCOU_ILEGIVEL` |
| M5 | `cancelar` sem `revogarAtivos` | `revoga os links ativos` |
| M6 | `conferidoPor: null` gravado | `grava conferidoPor e conferidoEm` (+1) |
| M7 | auditoria de leitura com ação errada | `audita LEU_DOCUMENTO` |
| N1 | `lerDocumentoDaAdmissao` sem filtro `admissaoId` | 15 testes |
| N5 | `lerArquivo` sem auditoria | `audita LEU_DOCUMENTO` |
| N6 | alvo de `LEU_DOCUMENTO` trocado por `documentoId` | `audita LEU_DOCUMENTO` |
| N8 | ramo de `arquivoId === null` trocado | `documento sem arquivo: 404` |
| N9 | `cancelar` sem `travarAdmissaoAberta` | 2 testes (409 fechada) |
| N10 | `cancelar` grava `COMPLETA` | status CANCELADA |
| N11 | auditoria de `cancelar` com `APROVOU` | `audita CANCELOU` |
| N13 | `revogarAtivos` na admissão errada | revogação do link |
| N14 | `cancelar` sem auditoria | `audita CANCELOU` |
| N15 | ator da auditoria com `usuarioId` nulo (cancelar) | CANCELOU sem usuário |
| N16 | `recalcularEstado` removido | 4 testes de transição de status |
| N17 | `conferidoEm` não gravado | `grava conferidoPor e conferidoEm` |
| N18 | `aprovar` aceita origem `ILEGIVEL` | `documento ILEGIVEL: 409` |
| N19 | `marcarIlegivel` sem origem `APROVADO` | `APROVADO vira ILEGIVEL` |
| N20 | `motivoRecusa` sempre genérico | `409 documento ja aprovado` |
| N24 | ator da auditoria de conferência nulo | 2 testes de auditoria |

### Mortos só no e2e (o mock do unit mascara)

| Mutante | O que erra | Mata |
| --- | --- | --- |
| N7 | `armazenamento.ler` com o escritório errado | 2 testes do `conferencia.e2e` (leitura cross-tenant) |
| N23 | `lerArquivo` sem `{ usuarioId }` no `tenant.run` | 2 testes do `conferencia.e2e` (auditoria com usuário) |

### Mortos com os testes adicionados nesta task

| Mutante | O que erra | Teste que matou (novo) |
| --- | --- | --- |
| M2 | `count !== 1` do `updateMany` removido (defesa extra) | `updateMany devolvendo 0 com documento na origem: 409 e nada auditado` |
| N21 | ordem invertida: documento lido antes da trava da admissão (404 em vez de 409 em admissão fechada com documento inexistente) | `admissao %s com documento inexistente: 409 admissao fechada, nao 404` |
| N4 | cheque `bytes === null` removido (404 vira crash ou 200 vazio) | `armazenamento devolve nulo com mime preenchido: 404 e nada auditado` |

Sobre M2: sem o teste novo, sobreviviam unit e e2e. O lock `FOR NO KEY UPDATE` na linha da admissão
(o único, painel e rota pública) torna o `count 0` inalcançável no estado atual do código; a guarda é
defesa contra um escritor futuro sem lock. Optou-se por matar com teste direto do contrato (mock
devolvendo `count: 0`) em vez de registrar como equivalente.

### Equivalentes justificados (não matáveis no estado atual)

| Mutante | O que erra | Por que equivalente |
| --- | --- | --- |
| N2, N12, N25 | `escritorioId` removido do `where` (leitura de documento, `updateMany` do cancelar e da conferência) | RLS já esconde a linha de outro escritório; é a mesma defesa em profundidade do `HEAD` (Tasks 4 e 6), com os testes de catálogo/grants fixando o `where` no SQL |
| N22 | `if (!linha) throw` em `travarAdmissaoAberta` removido | `travarAdmissao` já devolve 404 quando a linha não existe; o ramo é inalcançável |
| N3 | cheque `mime === null` removido | só exercita com dado inconsistente (arquivo sem mime), que a rota pública não grava; serve ao narrowing do TypeScript. O par dele (N4) foi morto com teste próprio |

## NÃO verificado (continua do handoff, continua em aberto)

- Corrida real do `FOR NO KEY UPDATE` sob concorrência — os e2e exercitam o SQL serializado; a guarda do
  `updateMany` mascara o resto em ambiente sem concorrência real.
- Queda no meio de um commit; e2e repetido 15 ou 30 vezes (só `publico.e2e` tem histórico); e2e em
  fuso além dos três testados (`fluxo-r1` rodou São Paulo, UTC e Tóquio; o revisor também viu verde
  em Kiritimati).
- Memória real sob uploads simultâneos; comportamento atrás de proxy; igualdade de tempo de resposta
  entre casos de link inválido.
- Teste de carga, backup provado, MFA (fora da v1).
