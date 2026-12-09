# Mensageria (e-mail via Resend) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Enviar e-mail transacional real pelo domínio praxishq.com.br (Resend), com outbox cifrado por escritório e três consumidores: link de admissão, lembretes (admissão e módulo Lembretes) e avisos internos.

**Architecture:** Outbox `MensagemEmail` (RLS, conteúdo cifrado AAD por linha, máscara p/ listagem); transporte Resend HTTP cru via `fetch` (zero dependência nova); envio tentado de forma assíncrona no request que enfileira + drenagem explícita por escritório. Sem cron (fase B).

**Tech Stack:** NestJS + Prisma (padrão do repo), `fetch` nativo, Resend API.

**Spec:** `docs/superpowers/specs/2026-12-07-mensageria-backend-design.md` (aprovada pelo dono em 2026-12-09).

## Global Constraints

- **Nenhuma dependência nova.** Resend = `POST https://api.resend.com/emails`, headers `Authorization: Bearer <key>`, `Content-Type: application/json`, **`User-Agent` obrigatório em fetch cru (senão 403 código 1010)**; body `{ from, to: string[], subject, text }`; 200 `{ id }`; 400 parâmetro inválido; 401/403 chave; 429 rate limit; 5xx servidor. Timeout de 10s (`AbortSignal.timeout`).
- Env: `PRAXIS_RH_RESEND_API_KEY` (ausente = transporte desligado, mensagens ficam em `FILA` com `ultimoErro='resend nao configurado'`); `PRAXIS_RH_MENSAGERIA_DE` (default `no-reply@praxishq.com.br`); `PRAXIS_RH_RESEND_URL` (default `https://api.resend.com/emails`; e2e aponta para stub local); `PRAXIS_RH_URL_APP` (base do link do candidato, default `http://localhost:4200`; documentar, front real define).
- Estados: `FILA | ENVIADA | FALHA`; `tentativas` máx 5; erro **fatal** (400/401/403) marca `tentativas=5` (não retrya); transiente (429/5xx/rede/timeout) incrementa.
- RLS `tenant_isolation` + FORCE; grants: app faz SELECT/INSERT/UPDATE apenas em (`estado`,`tentativas`,`ultimoErro`,`enviadoEm`,`atualizadoEm`); sem DELETE; `usuarioId` nunca em coluna sensível.
- Conteúdo (destinatário, assunto, corpo) cifrado com `aadDe('MensagemEmail', <coluna>, id, escritorioId)`; AAD de sistema usa literal `'sistema'` quando `escritorioId` nulo — **não acontece**: toda mensagem tem escritório.
- Auditoria: `RECURSOS += 'MensagemEmail'`, só `CRIOU` no enfileiramento. Erros HTTP com mensagem fixa, sem eco de dados.
- Gates do repo por arquivo mudado (jest `--runInBand`, nice/ionice/taskset; e2e na receita do HANDOFF com PG descartável na 5437).

## Review Focus

1. **Chave ausente no ar** → nenhum request do usuário quebra; mensagem fica `FILA` com erro legível; `reenviar` recupera depois que o env aparecer. (M1)
2. **429/5xx vs 400/401/403** → transiente retrya até 5; fatal não retrya (evita queimar rate limit reenviando lixo). (M1)
3. **Listagem nunca vaza conteúdo** — só máscara `j***@d***.com`; não existe rota de leitura de corpo. (M1)
4. **Dedupe por dia** de lembrete (mesmo `referenciaId`+`diaChave` não envia 2× no mesmo dia). (M2/M3)
5. **E-mail inválido/destino rejeitado** → `FALHA` com motivo, histórico de lembrete registra `FALHA`, resposta HTTP do negócio não muda de código (só campo `email: 'FILA'|'FALHA'`). (M2)

---

### Task M1: Outbox + transporte Resend + rotas de administração

**Files:**
- Modify: `backend/prisma/schema.prisma` (model `MensagemEmail`)
- Create: `backend/prisma/migrations/20261212000000_mensagem_email/migration.sql`
- Create: `backend/src/mensageria/transporte.ts` (porta + `ResendTransporte`), `backend/src/mensageria/mensagens.service.ts`, `backend/src/mensageria/mensagens.controller.ts`, `backend/src/mensageria/mensageria.module.ts`, `backend/src/mensageria/mascara.ts`
- Modify: `backend/src/app.module.ts` (import MensageriaModule); `backend/src/auditoria/auditoria.service.ts` (`RECURSOS += 'MensagemEmail'`); `backend/.env.example`; `backend/test/acesso-owner.ts` (cleanup `mensagemEmail` antes de usuario/escritorio)
- Test: `backend/src/mensageria/mensagens.service.spec.ts`, `backend/src/mensageria/mascara.spec.ts`, `backend/test/mensageria.e2e-spec.ts`

**Interfaces:**
- Consumes: `CriptografiaService`/`aadDe`, `AuditoriaService`, `TenantPrismaService` (padrão do repo).
- Produces (M2/M3 dependem destes nomes):
  - `type OrigemMensageria = 'ADMISSAO_LINK' | 'LEMBRETE_ADMISSAO' | 'LEMBRETE' | 'AVISO_INTERNO' | 'TESTE'`
  - `MensagensService.encaminhar(escritorioId: string, usuarioId: string | null, msg: { origem: OrigemMensageria; destinatario: string; assunto: string; corpo: string; referenciaId?: string; diaChave?: string; aguardar?: boolean }): Promise<{ id: string; estado: 'FILA' | 'ENVIADA' | 'FALHA' }>` — enfileira (auditado `CRIOU`), tenta envio (`aguardar: true` espera a tentativa; senão `setImmediate`); dedupe: se já existe linha com mesmo (`origem`,`referenciaId`,`diaChave`) → retorna `{ id, estado }` da existente sem criar.
  - `MensagensService.drenar(escritorioId: string, usuarioId: string): Promise<{ enviadas: number; falhas: number; puladas: number }>` — processa `FILA`/`FALHA` com `tentativas < 5` do escritório (cap 20 por chamada, ordem `criadoEm asc`).
  - `interface TransporteEmail { enviar(p: { para: string; assunto: string; texto: string }): Promise<void> }` — lança `ErroEnvioTransiente` | `ErroEnvioFatal` (com `mensagem` para `ultimoErro`, máx 300 chars, sem eco de conteúdo). Provide `TRANSPORTE_EMAIL` no módulo; testes trocam o provider.
  - `mascaraEmail(endereco: string): string` (ex.: `joao.marcos@gmail.com` → `j***@g***.com`).
- Rotas (ADMIN; `no-store`; `@RequerModulo('ADMIN_NAO')`? **não**: rotas globais autenticadas só papel ADMIN via guard de papel padrão do repo — usar o mesmo padrão de `usuarios`/config rotas admin): `GET /mensagens` (lista máx 200: `id, origem, destinatarioMascara, estado, tentativas, ultimoErro, criadoEm, enviadoEm`), `POST /mensagens/reenviar` → `drenar`, `POST /mensagens/teste` → `encaminhar(..., { origem:'TESTE', destinatario: emailDoProprioUsuario, assunto:'Teste Praxis.rh', corpo:'Se você leu isto, o Resend está plugado.', aguardar: true })`.

- [x] **Step 1: Testes que falham** — unit (`mensagens.service.spec.ts` com `tx` falso tipado no padrão dos specs do repo e `TransporteEmail` fake): enfileira cifra destinatário/assunto/corpo com AAD da linha + máscara correta + `CRIOU`; `aguardar:true` com transporte ok → `ENVIADA` + `enviadoEm`; transporte transiente → `FALHA tentativas=1`; transiente repetido 5× → `tentativas=5`; fatal → `tentativas=5` direto; sem chave (transporte `DesligadoTransporte`) → fica `FILA` com `ultimoErro='resend nao configurado'`; dedupe por (`origem`,`referenciaId`,`diaChave`) → não cria 2ª linha, `diaChave` nulo nunca dedupa; `drenar` cap 20 e pula `tentativas>=5`. `mascara.spec.ts`: os exemplos acima + e-mail curto/sem @ (mínimo `*`).
- [x] **Step 2:** rodar → FAIL.
- [x] **Step 3: Implementar** — model `MensagemEmail { id, escritorioId, origem, referenciaId?, diaChave? (String, 3 dígitos? NAO: String @db.VarChar(10), ex. '2026-12-09'), destinatarioCifrado, destinatarioMascara, assuntoCifrado, corpoCifrado, estado @default("FILA"), tentativas @default(0), ultimoErro?, enviadoEm?, criadoEm, atualizadoEm }` + `@@index([escritorioId, estado])` + `@@unique([origem, referenciaId, diaChave])` **não** (nullable não dedupa bem no Postgres) → índice único parcial via migration: `CREATE UNIQUE INDEX ... ON "MensagemEmail"("origem","referenciaId","diaChave") WHERE "referenciaId" IS NOT NULL AND "diaChave" IS NOT NULL;` (service dedupa por query também; o índice é o backstop). Migration com RLS/grants do padrão. `ResendTransporte`: fetch com UA `praxis-rh/1.0`, mapeamentos de status conforme Global Constraints; `ultimoErro` = `resend <status>` + primeiro campo `message`/`name` do JSON quando vier. Controller/module/env.example/cleanup.
- [x] **Step 4:** unit PASS.
- [x] **Step 5: e2e** `test/mensageria.e2e-spec.ts`: stub Resend com `node:http` na porta 0 (aleatória) — `PRAXIS_RH_RESEND_URL` do suite aponta pra ele; stub valida `Authorization`/`User-Agent` e grava o corpo; casos: ADMIN faz `POST /mensagens/teste` → stub recebeu, linha `ENVIADA`, `GET /mensagens` lista com máscara e **sem** qualquer substring do assunto no payload; ANALISTA → 403; escritório B não vê as mensagens de A (lista vazia); chave ausente (`RESEND_API_KEY=''` num suite paralelo? usar app2 com env vazio) → `POST /mensagens/teste` responde 200 com `estado:'FILA'` e stub não foi chamado; 429 no stub → `FALHA tentativas=1` → `POST /mensagens/reenviar` com stub ok → `ENVIADA`; catálogo: `UPDATE` de `destinatarioCifrado` pelo app role → permission denied (padrão `grants.e2e`).
- [x] **Step 6:** e2e PASS + build + eslint/prettier + `scan:segredos` → commit `feat(mensageria): outbox cifrado com transporte resend`.

### Task M2: Link de admissão e lembrete de documentos no e-mail do candidato

**Files:**
- Modify: `backend/prisma/schema.prisma` (`Pessoa.email String?`), migration `20261212010000_pessoa_email/migration.sql` (ALTER + grant UPDATE da coluna; sem RLS novo)
- Modify: `backend/src/admissoes/dto.ts` (`email?` em criar admissão), `backend/src/admissoes/admissoes.service.ts` (criar salva email na Pessoa e enfileira link; `novoLink` aceita `enviarEmail`), `backend/src/admissoes/admissoes.controller.ts` (body opcional em `POST :id/link`; novo `POST :id/lembrar`), `backend/src/admissoes/lembretes-enviados.service.ts` (canal EMAIL passa a ter escrita real via novo fluxo), `backend/src/admissoes/admissoes.module.ts` (imports MensageriaModule)
- Test: unit em `admissoes.service.spec.ts`/`configuracao-lembretes` existentes + e2e em `test/mensageria-admissoes.e2e-spec.ts`

**Interfaces:**
- Consumes: `MensagensService.encaminhar` (M1), `ConfigLembreteAdmissao`, `LembreteAdmissaoEnviado`, token do `LinkCandidatoService` (`links.criar` devolve `token`; URL = `${PRAXIS_RH_URL_APP}/admissao/${token}` — confirmar rota do front em `docs/CONTRATO-R1.md` ao implementar; manter o caminho num const única).
- Produces: criar admissão com `email` → resposta ganha `emailLink: 'ENVIADO' | 'FILA' | 'FALHA' | 'SEM_EMAIL'` (campo novo, aditivo); `POST /admissoes/:id/link` body opcional `{ enviarEmail?: boolean }` → mesma resposta + `emailLink`; `POST /admissoes/:id/lembrar` → 200 `{ email: 'ENVIADO' | 'FILA' | 'FALHA' | 'JA_ENVIADO_HOJE' | 'SEM_EMAIL' }` (usa `diaChave=hoje`, `referenciaId=admissaoId`; intervalo mínimo entre lembretes ao candidato = `repetirACadaDias` da config, verificado via `LembreteAdmissaoEnviado` com `canal='EMAIL'`; config `ativo=false` → 422 `lembretes desativados para este escritorio`; pessoa sem e-mail → `SEM_EMAIL` sem erro HTTP). Cada tentativa (qualquer resultado) escreve `LembreteAdmissaoEnviado { descricao: 'lembrete de documentos pendentes', canal: 'EMAIL', resultado: 'ENVIADO'|'FALHA'|'PENDENTE', motivo? }`.
- Corpo do link (texto puro, pt-BR, sem HTML): `"Olá, <nome>! <criador> convidou você para enviar os documentos de admissão. Acesse: <url> (expira em <data>)."`. Lembrete: pendências reais (`DocumentoEnviado status PENDENTE` → contagem) + mesma URL (link vigente do candidato, sem gerar token novo).

- [x] **Step 1: Testes que falham** (unit): criar com e-mail enfileira `ADMISSAO_LINK` com `referenciaId=admissaoId`, `diaChave=hoje`, `aguardar:false`; sem e-mail → `SEM_EMAIL`, nada enfileirado; lembrar com config inativa → 422; lembrar 2× no mesmo dia → 2ª `JA_ENVIADO_HOJE` e só 1 linha de outbox (dedupe M1); intervalo `repetirACadaDias` não cumprido (histórico de ontem com intervalo 3) → `JA_ENVIADO_HOJE`? não: 422 `intervalo entre lembretes` — decidir no passo 3 e espelhar no contrato; `LembreteAdmissaoEnviado` escrito com o resultado.
- [x] **Step 2:** FAIL. **Step 3:** implementar (DTO `email` `@IsEmail` opcional 3..120; grava `Pessoa.email` na criação — admissão existente sem e-mail recebe e-mail por `PUT`? **não nesta fatia**: só criar). **Step 4:** PASS.
- [x] **Step 5:** e2e com stub Resend: criar admissão com e-mail → stub recebe URL com o token do link; GET do link pelo candidato segue igual (regression); lembrar → stub recebe; repetir no mesmo dia → `JA_ENVIADO_HOJE`; `Pessoa.email` cifrado? **não** (texto simples como `telefone`, decisão da spec). Contrato: atualizar `docs/CONTRATO-R1.md` (campo `email`, `emailLink`, rota `lembrar`, canal EMAIL deixa de ser decorativo).
- [x] **Step 6:** gates + commit `feat(admissoes): link e lembrete por email do candidato`.

### Task M3: Lembretes vencidos + fechamento (HANDOFF/env/contratos)

**Files:**
- Modify: `backend/src/lembretes/lembretes.controller.ts` + `.service.ts` + `.module.ts` (novo `POST /lembretes/avisar-vencidos`, ADMIN)
- Modify: `docs/HANDOFF.md` (envs novos, checklist Resend do dono, estado da mensageria); `docs/CONTRATO-LEMBRETES.md`; `docs/CONTRATO-FOLHA.md` (sem mudança — conferir); `docs/superpowers/specs/2026-12-07-mensageria-backend-design.md` (status → aprovado)
- Test: unit no spec de lembretes existente + e2e no `mensageria` suite (mesmo arquivo ou novo)

**Interfaces:**
- Consumes: `encaminhar` (M1), `Lembrete` (`venceEm <= hoje`, aberto), `Usuario.email` (destinatário = `criadoPorId` do lembrete).
- Produces: `POST /lembretes/avisar-vencidos` → 200 `{ avisados: number, jaAvisados: number, semEmail: number }`; um e-mail **por usuário** agregando seus vencidos do dia (assunto `Lembretes vencendo (N)`, corpo lista `- <titulo> (vence <data>)`); dedupe `referenciaId=usuarioId`, `diaChave=hoje`, `origem='LEMBRETE'`.

- [x] **Step 1:** unit que falha: agrega por usuário (2 lembretes 1 e-mail), concluído não entra, sem e-mail conta `semEmail`, mesmo dia não reavisa. **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** PASS.
- [x] **Step 5:** e2e: ADMIN com 2 lembretes vencidos + stub Resend → 1 e-mail agregado; segunda chamada no mesmo dia → `jaAvisados`, stub quieto. **Step 6:** HANDOFF/contratos/status da spec + gates + commit `feat(lembretes): aviso diario de vencidos por email`.

## Desvios da implementação (2026-12-09, registrados no merge M3)

1. **`ADMISSAO_LINK` não dedupa** (plano sugeria dedupe geral): dedupe vale só para `LEMBRETE_ADMISSAO` e `LEMBRETE`. Se o dono gera um `novoLink` no mesmo dia, o e-mail precisa sair com o token **novo** — dedupar entregaria link revogado.
2. **`lembrar` gera link novo** quando não há link vigente: o token só existe em hash no banco (impossível reaproveitar o link já enviado, como insinuava o plano). Deviation documentada em `docs/CONTRATO-R1.md` (5.9-bis).
3. **`SEM_EMAIL` não escreve** `LembreteAdmissaoEnviado`: sem destinatário não há envio a historiar.
4. **422 de `lembrar`:** config inativa → `lembretes desativados para este escritorio`; intervalo `repetirACadaDias` não cumprido (medido do último EMAIL `LembreteAdmissaoEnviado`) → `intervalo entre lembretes`. Mesmo dia → `{ resultado: 'JA_ENVIADO_HOJE' }` (200), decidido no step 3 como previa.
5. **Auditoria:** a lista fechada de recursos do spec de auditoria estava desatualizada desde a folha task 3 (sessão paralela); reconciliada para incluir os recursos da folha + `MensagemEmail` (teste renomeado para "listas fechadas de recursos auditaveis").

## Self-Review

1. Cobertura da spec: outbox/transporte/rotas admin (M1), link+lembrar+Pessoa.email (M2), avisar-vencidos+docs (M3); anti-objetivos não têm task (por natureza); fase B (cron, WHATSAPP) fora de propósito.
2. Steps de uma coisa só; bodies só onde algoritmo não é determinado (nenhum necessário — máscaras/mapeamentos ficam descritos por teste).
3. Tipos: `encaminhar/drenar/TransporteEmail/mascaraEmail` idênticos em M1→M2/M3; `diaChave` sempre `YYYY-MM-DD` (10 chars).
4. Review Focus 1→M1 step1/5, 2→M1 step1, 3→M1 step5, 4→M2/M3 step1, 5→M2 step1/5.
5. Proporção: plano ≈ 1,5× a spec.
