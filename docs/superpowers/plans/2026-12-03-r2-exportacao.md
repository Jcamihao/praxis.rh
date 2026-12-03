# R2 exportação CSV Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Exportar uma admissão COMPLETA em CSV (estado EXPORTADA, auditoria, limite por hora) e mostrar `linksGerados` no detalhe.

**Architecture:** Rota única `POST /admissoes/:id/exportar` no módulo `admissoes`. Gerador CSV puro (sem Nest, sem banco) em arquivo próprio; `ExportacaoService` orquestra: limite, transação com trava, leitura da pessoa, marca, auditoria. O arquivo só é devolvido depois do commit.

**Tech Stack:** NestJS 11, Prisma 6.19, Postgres 16, Jest 30.

**Spec:** `docs/superpowers/specs/2026-12-03-r2-exportacao-design.md` (origem: `docs/SPEC.md`). Contrato R1: `docs/CONTRATO-R1.md`.

## Global Constraints

- Regra importantíssima do dono: Clean Architecture, Clean Code e SOLID em todo código novo. O revisor reprova o que violar.
- RLS ENABLE+FORCE, FKs compostas `(id, escritorioId)`, grants mínimos por coluna a `praxis_rh_app` (migration roda como `praxis_rh_owner`), sem DELETE.
- Trava `SELECT ... FOR NO KEY UPDATE` via `travarAdmissao`; contexto de tenant só via `TenantPrismaService.run`.
- Auditoria na mesma transação (falha fechada), só ids e constantes, nunca valor de campo.
- Erros nunca ecoam valor digitado. Mensagens do projeto: 409 `admissao fechada`, 404 `nao encontrado`.
- Tudo em português, Conventional Commits em português, um commit por tarefa com caminhos explícitos, sem amend, sem push.
- Máquina WSL leve: `nice -n 19 ionice -c3 taskset -c 0,1`, `NODE_OPTIONS=--max-old-space-size=1024`, Jest só `--runInBand` e um arquivo por vez com `sleep 3`, nunca build, lint e teste juntos, `free -m` e `uptime` entre lotes (disponível < 2 GB ou load > 3: esperar 30 s). Contêiner descartável `--memory 384m --cpus 0.5`, porta 5437 (conferir `ss -ltn`), derrubar no fim. Não tocar nos bancos e portas de outros projetos.
- Rode `graphify update .` após alterar código. Não commitar `CLAUDE.md`, `.claude/`, `graphify-out/`.

## Review Focus

1. Célula que começa com `=`, `+`, `-`, `@`, tab ou CR vira fórmula no Excel: prefixar com apóstrofo (Task 2).
2. Valor com vírgula, aspas ou quebra de linha (endereço) quebra a coluna: escapar RFC 4180 (Task 2).
3. Duas exportações simultâneas da mesma admissão: só uma muda o estado, a outra recebe o mesmo CSV sem segunda transição (Task 3).
4. Falha ao gravar auditoria: nada é marcado nem entregue (Task 3).
5. Admissão de outro escritório, CANCELADA ou EM_CONFERENCIA: 404 ou 409, sem arquivo (Task 3).

---

### Task 1: Estado EXPORTADA, migration e bloqueios

**Files:**
- Create: `backend/prisma/migrations/20261203100000_admissao_exportada/migration.sql`
- Modify: `backend/prisma/schema.prisma` (model `Admissao`), `backend/src/admissoes/estado-admissao.ts`, `backend/src/admissoes/admissoes.service.ts:206` (novoLink), `backend/src/publico/admissao-publica.service.ts:183`, e todo ponto que calcule `aberta` ou trate COMPLETA como fechada (`grep -rn "COMPLETA\|ESTADOS_FINAIS" backend/src`)
- Test: `backend/src/admissoes/estado-admissao.spec.ts`, `backend/test/grants.e2e-spec.ts`, specs dos serviços tocados

**Interfaces:**
- Produces: `STATUS_ADMISSAO` inclui `'EXPORTADA'`; `ESTADOS_FINAIS` inclui `'EXPORTADA'`; colunas `Admissao.exportadoEm DateTime?` e `Admissao.exportadoPorId String?` (FK composta com `Usuario`); grant UPDATE em `("status","exportadoEm","exportadoPorId")`.

- [ ] **Step 1: Testes que falham.** Em `estado-admissao.spec.ts`: `calcularStatus` com `atual: 'EXPORTADA'` devolve `'EXPORTADA'` para qualquer entrada. No `grants.e2e-spec.ts`: `colunasComUpdate('Admissao')` igual a `['exportadoEm','exportadoPorId','status']` (ordem que a função já devolve). Specs: `novoLink` e escrita do candidato em admissão EXPORTADA respondem 409 (`admissao fechada`); o candidato com link válido de EXPORTADA recebe `aberta=false`.
- [ ] **Step 2: Rodar** os arquivos afetados, um por vez, e ver falhar.
- [ ] **Step 3: Migration** (como owner): trocar o CHECK `Admissao_status_check` para incluir `'EXPORTADA'`; `ADD COLUMN "exportadoEm" TIMESTAMP(3)`, `"exportadoPorId" TEXT`; FK composta `(exportadoPorId, escritorioId)` para `Usuario(id, escritorioId)` RESTRICT/CASCADE; CHECK de coerência (`exportadoEm` e `exportadoPorId` ambos nulos ou ambos preenchidos); `REVOKE UPDATE` e depois `GRANT UPDATE ("status","exportadoEm","exportadoPorId") ON "Admissao" TO praxis_rh_app`. Atualizar `schema.prisma` e rodar `prisma generate`.
- [ ] **Step 4: Código.** Incluir EXPORTADA nas listas do `estado-admissao.ts`. Em `novoLink` e no serviço público trocar a comparação direta com COMPLETA por `ESTADOS_FINAIS.includes(status)`. Nenhuma mudança de contrato para COMPLETA e CANCELADA.
- [ ] **Step 5: Verificar.** Specs tocados verdes, um arquivo por vez; `grants.e2e-spec.ts` e `admissoes.e2e-spec.ts` verdes no Postgres descartável; build limpo.
- [ ] **Step 6: Commit** `feat(admissoes): estado EXPORTADA e colunas de exportação`.

### Task 2: Gerador CSV puro

**Files:**
- Create: `backend/src/exportacao/csv-admissao.ts`
- Test: `backend/src/exportacao/csv-admissao.spec.ts`

**Interfaces:**
- Produces: `export type LinhaExportacao = { empresa: string; nome: string; cpf: string; rg: string; nascimento: string; endereco: string; telefone: string; cargo: string; dataInicio: string }` e `export function gerarCsvAdmissao(linha: LinhaExportacao): string`.

- [ ] **Step 1: Testes que falham** (cada um com a saída exata): cabeçalho fixo `empresa,nome,cpf,rg,nascimento,endereco,telefone,cargo,dataInicio`; a saída começa com o BOM (caractere U+FEFF, usar `String.fromCharCode(0xfeff)` no teste); linhas separadas e terminadas por CR+LF; célula com vírgula, aspas (duplicadas) ou LF vai entre aspas; célula começando com `=`, `+`, `-`, `@`, tab ou CR recebe `'` na frente (e depois o escape normal); célula vazia fica vazia; acentos preservados.
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar** com duas funções internas de uma responsabilidade cada (neutralizar fórmula, escapar RFC 4180). Sem dependência externa, sem Nest.
- [ ] **Step 4: Rodar e ver passar.**
- [ ] **Step 5: Commit** `feat(exportacao): gerador CSV com proteção contra fórmula`.

### Task 3: Serviço, rota, limite e auditoria ★

**Files:**
- Create: `backend/src/exportacao/exportacao.service.ts`, `backend/src/exportacao/limite-exportacao.ts`
- Modify: `backend/src/auditoria/auditoria.service.ts` (ACOES: `'EXPOROU'`), `backend/src/admissoes/admissoes.controller.ts`, `backend/src/admissoes/admissoes.module.ts`, `backend/src/auditoria/auditoria.service.spec.ts`
- Test: `backend/src/exportacao/exportacao.service.spec.ts`, `backend/src/exportacao/limite-exportacao.spec.ts`, `backend/src/admissoes/admissoes.controller.spec.ts`

**Interfaces:**
- Consumes: `gerarCsvAdmissao` (Task 2), `travarAdmissao`, `PessoasService.ler`, `AuditoriaService.registrar`, `LimiteTentativasService.restante/registrarFalha`, `LimitePublicoException` e `LimitePublicoFilter` (429 com `Retry-After`; reaproveitar sem copiar lógica; se o filtro estiver preso ao módulo público, mover para `comum/` com o mesmo comportamento e manter os testes atuais verdes).
- Produces: `ExportacaoService.exportar(escritorioId: string, usuarioId: string, admissaoId: string): Promise<{ csv: string; nomeArquivo: string }>`, `nomeArquivo = 'admissao-<id>.csv'`; `LimiteExportacao.contar(usuarioId: string): void` (30 por usuário por hora, lança 429).

- [ ] **Step 1: Testes que falham (serviço, com mocks do tenant):** COMPLETA vira EXPORTADA, grava `exportadoEm` e `exportadoPorId`, registra `EXPOROU` recurso `Admissao`; EXPORTADA devolve o CSV sem mudar estado e audita; AGUARDANDO_CANDIDATO, EM_CONFERENCIA e CANCELADA: 409 `admissao nao esta completa` sem tocar na pessoa; admissão inexistente ou de outro escritório: 404 `nao encontrado`; falha na auditoria propaga o erro e nenhum CSV é devolvido; a ordem é trava, leitura, update, auditoria dentro de um `tenant.run`. Limite: a 31ª chamada na hora lança 429 e as anteriores não; chave por `usuarioId`. Controller: rota `POST :id/exportar`, `HttpCode 200`, `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, `Content-Type: text/csv; charset=utf-8`, `Content-Disposition: attachment; filename="admissao-<id>.csv"`, `ParseUUIDPipe`.
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar** `exportar`: `limite.contar` antes do banco; dentro do `tenant.run(escritorioId, fn, { usuarioId })`: `travarAdmissao`, recusar fora de COMPLETA e EXPORTADA, ler admissão e empresa, `pessoas.ler`, montar `LinhaExportacao` (datas em `YYYY-MM-DD`, sem conversão de fuso), se COMPLETA fazer `updateMany` condicionado a `status: 'COMPLETA'` e conferir `count === 1`, auditar, devolver o CSV. Dado em claro só em memória.
- [ ] **Step 4: Rodar e ver passar**, um arquivo por vez.
- [ ] **Step 5: Commit** `feat(exportacao): exportar admissão completa em CSV com auditoria e limite`.

### Task 4: linksGerados, e2e, mutantes e documentos

**Files:**
- Modify: `backend/src/admissoes/admissoes.service.ts` (`lerDetalhe` e `SELECAO_DETALHE`), `backend/src/admissoes/dto.ts`, specs do detalhe, `docs/SPEC.md` (marcar R2), `docs/HANDOFF.md`
- Create: `backend/test/exportacao.e2e-spec.ts`, `docs/CONTRATO-R2.md`, `docs/TELAS-R2.md`, `docs/MUTANTES-R2.md`

**Interfaces:**
- Produces: `AdmissaoDetalheDto.linksGerados: number` (total de `LinkCandidato` da admissão, inclusive revogados).

- [ ] **Step 1: Testes que falham:** detalhe devolve `linksGerados` 1 após criar e 2 após novo link; e2e real: dois escritórios; fluxo completo até COMPLETA e exportar (200, CSV com BOM, linha esperada, estado EXPORTADA, auditoria `EXPOROU` com `usuarioId`); baixar de novo (200, estado igual, segundo registro de auditoria); EM_CONFERENCIA e CANCELADA 409; escritório B exportando a admissão de A: 404; sem sessão 401; 31ª exportação 429 com `Retry-After`; célula `=1+1` no endereço sai com apóstrofo; corpo não contém `hashToken`, `v1.` nem token; link do candidato em EXPORTADA responde `aberta=false` e 409 ao escrever. Rodar sob `TZ=UTC`, `America/Sao_Paulo`, `Asia/Tokyo`.
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar** `linksGerados` com `_count` do Prisma na seleção do detalhe, sem coluna nova.
- [ ] **Step 4: Suites verdes** em lotes leves; scan de vazamento nos corpos.
- [ ] **Step 5: Mutantes** (um por vez, só o arquivo afetado): sem BOM, sem CRLF, sem prefixo de fórmula, sem escape de aspas, limite 30 vira 31, sem auditoria, update sem condição de COMPLETA, EXPORTADA fora dos finais, trava removida, escritório removido do `where`. Registrar mortos, sobreviventes e equivalentes em `docs/MUTANTES-R2.md`, com seção "NÃO verificado".
- [ ] **Step 6: Documentos.** `CONTRATO-R2.md` (rota, respostas, erros, cabeçalhos, `linksGerados`, aviso de dado em claro). `TELAS-R2.md` (botão Exportar, confirmação com aviso, contador de links, estado EXPORTADA). Atualizar `docs/SPEC.md` e `docs/HANDOFF.md` com números verdes e data.
- [ ] **Step 7: Commits** separados: `feat(admissoes): contagem de links gerados`, `test(exportacao): e2e do fluxo e mutantes`, `docs(r2): contrato, telas e handoff`.
