# Revisão: perfil contábil da empresa (item 17)

Data: 2026-12-09. Branch `feat/perfil-contabil` (base `develop` e11fd74). Feito pelo dev (haiku) nesta sessão. Conferência independente do agente principal: **pendente**.

## Números verdes (dev, 2026-12-09)

**Unit (3 fusos: UTC, America/Sao_Paulo, Asia/Tokyo; todos iguais):**
- `perfil-contabil.regras.spec.ts`: 45 testes.
- `perfil-contabil.dto.spec.ts`: 17 testes.
- `perfil-contabil.service.spec.ts`: 10 testes.
- `empresas.service.spec.ts` (existente): 4 testes.

**E2E com Postgres descartável (`postgres:16-alpine`, porta 5500, `--memory 384m --cpus 0.5`, removido ao fim):**
- `empresas-perfil-contabil.e2e-spec.ts`: 26 testes. Repetido 15 vezes em lotes de 5: 26/26 em todas.
- `grants.e2e-spec.ts`: 38 (com a asserção nova das 4 colunas).
- `empresas.e2e-spec.ts`: 17.
- `admissoes.e2e-spec.ts`: 18.
- `empresas-rls.e2e-spec.ts` (rodado fora do config padrão): 14.

**Qualidade:** eslint limpo nos arquivos alterados; prettier aplicado; `nest build` sem erro.

## Mutantes (um por vez, só o spec afetado, arquivo restaurado e conferido)

Total: 23. Mortos: 23. Sobreviventes: 0 após teste novo. Equivalentes: nenhum identificado.

| Mutante | Spec | Resultado |
|---|---|---|
| U1 grau `<=` vira `<` | regras | morto |
| U2 FAP máximo 2.0001 | regras | morto |
| U3 FAP mínimo 0.4999 | regras | morto |
| U4 aceita 5 casas no FAP | regras | morto (após regex corrigido) |
| U5 troca de convenção não é mudança | regras | sobreviveu, morto após teste novo |
| U6 null não limpa | regras | morto |
| U7 FAP sem 4 casas | regras | morto |
| U8 null não limpa FAP | regras | sobreviveu, morto após teste novo |
| U9 DTO trata tudo como informado | dto | morto |
| U10 DTO grau máximo 4 | dto | morto |
| U11 DTO sem validador de FAP | dto | morto |
| U12 DTO sem IsUUID | dto | morto |
| S1 sem FOR NO KEY UPDATE | service | morto |
| S2 sem checagem de convenção | service | morto |
| S3 sem auditoria | service | morto |
| S4 audita sem mudança | service | morto |
| S5 recibo devolve o enviado | service | morto |
| S6 lock sem filtro de escritório | service | morto (só unit; RLS mascara no e2e) |
| S7 update sem escritório | service | morto |
| S8 ação LEU em vez de ALTEROU | service | morto |
| S9 corpo vazio aceito | service | morto |
| C1 PUT sem papel ADMIN | e2e | morto |
| E1 GET sem perfil | e2e | morto |

Testes novos feitos para sobreviventes: troca de convenção é mudança; null limpa fap e convenção; `1.00001` recusado; checks do banco (fap 2.0001, grau 4, regime inválido) rejeitados pelo CHECK.

**Não rodado como mutante:** CHECK e GRANT da migration (exigiria banco novo a cada mutante). Coberto por teste: CHECK no e2e e lista de grants no spec de grants.

## Desvios e decisões

1. **Auditoria sem valores (decisão aberta do dono).** O item 17 pede valor anterior e novo. O `AuditoriaService` do repo grava só ação e alvo e proíbe valor de campo. Implementei só `ALTEROU`. Opções: (A) manter sem valores (recomendado: segue a regra do repo); (B) tabela de alteração própria, como o `VinculoAlteracao` do item 14.
2. **`PerfilContabilService` separado** em vez de método dentro de `EmpresasService`. Motivo: uma responsabilidade por classe.
3. **Schema:** `ConvencaoFolha` ganhou o lado de volta da relação (`empresasComPadrao`). Só muda o Prisma, não o banco.
4. **Helper de teste `test/acesso-owner.ts`:** zera `convencaoPadraoId` antes de apagar convenções. Sem isso a limpeza quebra pela FK nova.
5. **Carga da máquina:** durante os lotes de repetição a carga ficou entre 4,3 e 4,8, acima do limite de 3. Rodei sem esperar. Desvio da regra da máquina leve; registrado.
6. **Prisma:** `prisma generate` feito antes de rodar os testes.

## NÃO verificado

- Conferência independente do agente principal (diffs, testes, integração).
- Mutantes de CHECK e GRANT da migration (ver acima).
- Fusos no e2e: não rodado. Motivo: a feature não tem lógica de data.
- Suíte completa do backend: rodei só os arquivos que tocam EmpresaCliente.
- Migration aplicada em banco novo, não em cópia do banco de produção.
- Frontend: nada alterado nesta entrega.
- `npm audit`: não tocado.
- Postgres de dev em outras portas (5432, 5437 e 5463): não tocados.


## Rodada 2 (2026-12-09): correções da revisão sonnet

Revisão sonnet: sem BLOQUEIA e sem ALTO; código de produção ok; testes fracos. Ajustes:

- **M1 concorrência.** Service passou a gravar só o diff lido sob lock (`camposAlterados`). Novo teste: 10 pares com campos disjuntos (`grauRisco` e `fap`), ambos gravados em todos. Novo teste: 10 pares com o mesmo valor, só um audita. Mutante S1 (sem `FOR NO KEY UPDATE`) morto no e2e em 3 de 3 execuções (1 ou 2 testes falharam em cada). Obs.: com UPDATE de diff, campos disjuntos não se perdem mesmo sem lock; o lock é o que garante o par de mesmo valor e a checagem de convenção.
- **M2 RLS direto.** Papel app no escritório B, sem filtro de escritório: UPDATE da empresa do A retorna 0 linhas; SELECT ... FOR NO KEY UPDATE retorna []. Passou.
- **M3 guarda de convenção.** Grants: `ConvencaoFolha` sem UPDATE em `empresaClienteId` nem `escritorioId`. Passou (grants 39/39).
- **B1 whitelist.** Asserção exata `['nome']`.
- **B2 fap invalido.** Lançado como `Error` na regra pura, inalcançável pela API: o DTO usa o mesmo `normalizarFap`. Teste de invariante no spec de DTO: todo fap aceito normaliza sem erro. Não virou BadRequest para não pôr framework na regra.
- **B3 contrato.** `01.5` e `00.5` aceitos e normalizados (teste unit e contrato).
- **B5 contrato.** Rollback manual escrito e testado em banco descartável: colunas, constraints e linha de migration removidas (`DELETE 1`), colunas restantes 0.
- **Auditoria** segue sem valores (decisão do dono pendente).

Números da rodada 2 (dev, 2026-12-09):
- Unit nos 3 fusos (UTC, America/Sao_Paulo, Asia/Tokyo), iguais: regras 49, dto 18, service 10, empresas.service 4.
- E2E novo: 29/29. Grants: 39/39.
- Mutantes da rodada: S1 morto (e2e, 3/3); S6 morto (unit, 1 falha de 10).
- eslint, prettier, `nest build`: limpos.
- Contêiner descartável com porta livre; derrubado ao fim.

NÃO verificado nesta rodada: mutantes de CHECK e GRANT da migration; e2e nos fusos (sem lógica de data); conferência independente do agente principal.
