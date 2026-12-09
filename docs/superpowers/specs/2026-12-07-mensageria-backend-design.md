# Mensageria (e-mail transacional via Resend) — design do backend

- Data: 2026-12-07
- Status: **aprovado — implementado nos três marcos (M1 outbox/transporte, M2 admissão, M3 lembretes)** — plano `docs/superpowers/plans/2026-12-09-mensageria.md` (pedido do dono em 2026-12-07: "configurar o serviço de mensageria… envio de email praxishq.com.br"; domínio já apontado para o **Resend** pelo dono; escopo escolhido pelo dono: "1, 2 e lembretes").
- Backend primeiro; nenhuma tela.

## 1. Porquê e o que existe hoje

O app nunca enviou e-mail: e-mail é só dado de login (Usuario) e o link de admissão do candidato é devolvido pela API para o analista copiar. A config de lembretes de admissão (`ConfigLembreteAdmissao`, com `canal: 'EMAIL'` por padrão) e o histórico (`LembreteAdmissaoEnviado`) existem **órfãos** — ninguém os escreve porque o canal não existia. Este design cria o canal e os três primeiros consumidores.

## 2. Decisões (meus calls, salvo indicação do dono)

- **Transporte = Resend API HTTPS** via `fetch` nativo (Node 22): **zero dependência nova**. Env: `PRAXIS_RH_RESEND_API_KEY` (sem ela, transporte "desligado": mensagens entram em FILA e nada quebra) e `PRAXIS_RH_MENSAGERIA_DE` (default `no-reply@praxishq.com.br`). Base URL sobreposicionável por env (`PRAXIS_RH_RESEND_URL`) para testar contra stub local.
- **Outbox no banco, fila por escritório.** `MensagemEmail`: `escritorioId`, `origem` (`ADMISSAO_LINK | LEMBRETE_ADMISSAO | LEMBRETE | AVISO_INTERNO | TESTE`), `referenciaId?` (link/lembrete/admissão relacionados), `diaChave?` (dedupe de lembrete do dia), destinatário/assunto/corpo **cifrados** (AAD canônico por linha, padrão do repo) + `destinatarioMascara` (`j***@d***.com`) para listagem, `estado` (`FILA | ENVIADA | FALHA`), `tentativas` (máx 5), `ultimoErro`, `enviadoEm`, `criadoEm`/`atualizadoEm`. RLS `tenant_isolation`, grants mínimos (UPDATE só estado/tentativas/erro/enviadoEm), **sem DELETE por rota**.
- **Envio assíncrono simples, sem scheduler**: `encaminhar()` grava e dispara tentativa em `setImmediate` com `tenant.run` do próprio escritório (nada de varredura cross-tenant — RLS continua fechado). `POST /mensagens/reenviar` (ADMIN) drena `FILA`/`FALHA` do escritório (cobre transporte fora do ar e processo que caiu no meio). Cron de verdade é fase B (quando houver infra).
- **Nada de corpo pela API, nunca.** `GET /mensagens` (ADMIN) lista metadados (origem, máscara, estado, datas). O conteúdo só é decifrado internamente para envio. Auditoria: `RECURSOS += MensagemEmail`, `CRIOU` no enfileiramento (lista de estados fica na tabela; sem ruído de auditoria por tentativa).
- **E-mail do candidato**: `Pessoa.email String?` (campo novo, texto simples como `telefone`, validado 3..120) + `email?` no DTO de criar admissão. Link com envio: `POST /admissoes/:id/link` aceita `enviarEmail: true` (body opcional, resposta inalterada) e a criação de admissão com `email` envia o link inicial automaticamente (fail-safe: e-mail em FILA não muda a resposta HTTP).
- **Lembretes (dois sentidos)**: (a) *admissão*: `POST /admissoes/:id/lembrar` (ADMIN/ANALISTA) envia lembrete de documentos pendentes ao candidato respeitando a config do escritório (horário-minimo entre envios via `LembreteAdmissaoEnviado`, `canal: 'EMAIL'`, `resultado: 'ENVIADO'|'FALHA'`); dedupe por `diaChave` no outbox. O scanner automático (disparo por `dias`/`hora` da config) é fase B com o cron. (b) *módulo Lembretes*: `POST /lembretes/avisar-vencidos` (ADMIN) enfileira e-mail para quem criou cada lembrete aberto com `venceEm <= hoje` ainda não avisado naquele dia (mesmo dedupe). Gatillado sob demanda pelo front/host; fase B automatiza.
- **Notificações internas**: `NotificarService` interno (porta para os módulos: fechar folha, férias aprovadas… cada um pluga na sua task) + `POST /mensagens/teste` (ADMIN; manda e-mail de teste para o próprio usuário) para o dono validar a chave do Resend end-to-end.

## 3. Anti-objetivos

Inbox/respostas, HTML/template designer, unsubscribe, WhatsApp (canal da config continua só EMAIL suportado — WHATSAPP devolve 422 enquanto não houver provedor), marketing, cron agora, qualquer leitura de corpo via API.

## 4. Gates e infra

TDD nos padrões do repo (unit com transporte fake; e2e com stub HTTP local do Resend lido pelo outbox; RLS/grants como nas outras tabelas; sem segredos no commit). **Do lado do dono**: criar a API key do Resend e pôr `PRAXIS_RH_RESEND_API_KEY` no env do servidor; confirmar no painel do Resend que `praxishq.com.br` está verificado (SPF/DKIM dele). Checklist vai pro `docs/HANDOFF.md`.
