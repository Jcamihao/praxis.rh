# Plano: prontidão comercial do praxis.rh (7 frentes)

Data: 2026-12-19. Estado: **proposta para o dono aprovar**; nada aqui foi executado, exceto o que está marcado "feito".

Pergunta que originou o plano: "o app está pronto para comercializar?". Resposta: **pronto para um piloto pago com 2 a 3 empresas acompanhadas de perto; não para venda em escala.** Estas 7 frentes fecham a diferença. Ordem recomendada: **1 → 2 → (3 e 4 em paralelo) → 5 → 6 → 7**. O piloto (6) só começa com 2 e 4 prontas e o front mínimo da 3.

## Estado de partida (2026-12-19)
- Produção: backend **v0.6.1** (hotfix feito: migrations 75 de 75, backend saudável, rotas novas respondem 401 sem login), frontend e landing **v0.5.9**. 1 conta e 1 usuário.
- O deploy da v0.6.0 falhou na migration do desligamento (backfill sob FORCE RLS sem linha visível) e foi corrigido na v0.6.1; guard novo evita a repetição.
- Achado do deploy: o contêiner `backend` **não tem** `DATABASE_URL_OWNER`; o comando do cron (`escritorio:testes-vencidos`) exige o papel dono. O cron precisa rodar por um serviço do compose com o ambiente do `migrate` (ver frente 2).

---

## Frente 1. Release confiável e produção em dia
**Objetivo:** nenhum release novo quebra a produção; o front acompanha o backend.
**Tarefas**
1. **Ensaio de migration com dado em todas as tabelas alteradas** (lição da v0.6.0): fixture sintética que insere pelo menos uma linha em cada tabela tocada pelas migrations novas, aplicada sobre o esquema da última tag; roda antes de todo release. Comando único em `backend/scripts/` ou no `package.json`.
2. **Runbook de release** em `docs/RELEASE.md`: portões (tsc, lint, unit, e2e, ensaio, `docker build` com 2 GB), backup, build na tag, troca só do `BACKEND_IMAGE`, `migrate`, conferências, rollback, e o que fazer quando o `migrate` falha (`up -d --no-deps backend` e `migrate resolve --rolled-back`).
3. **Compose da VPS versionado**: hoje o `docker-compose.prod.yml` da VPS tem uma edição local não commitada (variáveis do Resend). Levar para o repositório `infra-vps` ou documentar.
4. **Release do front** (depende da frente 3): v0.7.0 com as telas novas; o backend v0.6.1 já as sustenta.
**Pronto quando:** dois releases seguidos (um de backend, um de front) sem incidente, com o runbook seguido à risca.
**Decisão do dono:** nenhuma.

## Frente 2. Operação mínima (backup, restauração, alerta, cron)
**Objetivo:** perder no máximo 24 horas de dado e saber em minutos se algo caiu.
**Tarefas**
1. **Backup automático diário** (`pg_dump | gzip`, às 03:00 UTC) com retenção de 14 diários e 8 semanais, integridade conferida (`gzip -t` e contagem de tabelas) e arquivo com permissão 600. Hoje o dump é manual.
2. **Cópia fora da VPS** (o backup na mesma máquina não protege de perda do servidor): destino a definir.
3. **Teste de restauração** mensal, em contêiner descartável, com contagem de linhas das tabelas principais e o login de um usuário de teste. Registrar a data e o resultado.
4. **Monitoramento externo** de `/api/saude` a cada minuto (serviço gratuito de uptime) com aviso por e-mail ou Telegram; alertas locais de disco (`> 80%`) e de contêiner não saudável.
5. **Cron do teste de 14 dias** (`0 12 * * *`, UTC): um serviço `jobs` no compose com a imagem do backend e o ambiente do `migrate` (papel dono), `npm run --silent escritorio:testes-vencidos`, `flock`, log com rotação, alerta se o código de saída for 1.
6. **Logs com rotação** (`docker` `max-size`/`max-file`) e conferência de que nenhum log guarda dado pessoal.
7. **Tarefa própria do `npm audit`** (8 achados transitivos: CLI do Prisma, `minio`, `stream-json`): avaliar Prisma 7 e a versão do `minio`, com ensaio completo.
8. **Segredos:** inventário e plano de rotação (chave mestra, JWT, Resend); a chave mestra perdida torna os dados cifrados irrecuperáveis, então a cópia dela entra no plano de recuperação.
**Pronto quando:** um backup automático restaurado com sucesso, alerta de queda testado de verdade (derrubar o backend de propósito no horário combinado) e o cron rodou 3 dias seguidos.
**Decisões do dono:** destino da cópia fora da VPS; canal de alerta (e-mail, Telegram).

## Frente 3. Front e Design
**Objetivo:** o que o backend já entrega aparece nas telas.
**Tarefas**
1. **Dono leva `docs/PROMPT-CLAUDE-DESIGN-FRONT-PENDENTE.md` (11 itens) ao Claude Design.**
2. **Ordem de construção por valor para o piloto:** (a) item 5, "teste encerrado" e aviso de dias restantes (obrigatório antes de criar conta de teste em produção: o front v0.5.9 não trata o 402); (b) item 4, usuários e convite (desenho oficial); (c) item 11, desligamento e dossiê; (d) itens 2 e 3, calendário e conferência do DP; (e) item 1, Ponto por exceção; (f) itens 7 a 10.
3. **Testes:** specs por tela, e2e Playwright dos fluxos críticos (login, convite, admissão, ponto, folha, desligamento), conferência no navegador real em desktop e celular.
4. **Orçamento de CSS e bundle:** hoje 521,52 kB contra 500 kB, e `tela-configuracoes.scss` com 9,53 kB contra 8 kB; resolver antes do release do front.
5. **Teste frágil do Ponto** (4,9 s de 5 s): estabilizar.
**Pronto quando:** os itens 5, 4 e 11 estão em produção e o dono passou por eles no navegador.
**Decisões do dono:** ponto de entrada do registro por exceção (recomendado: tela própria); mostrar o tipo da ausência no dossiê (depende da frente 5).

## Frente 4. LGPD e privacidade
**Objetivo:** poder receber dado pessoal real de candidato e colaborador sem risco jurídico evitável.
**Tarefas**
1. **Política de privacidade e termos de uso** (texto, em português simples) e **aviso de privacidade** na tela do candidato, antes de qualquer campo.
2. **Papéis na LGPD:** a empresa cliente é controladora; o praxis.rh é operador. Contrato de tratamento de dados (DPA) padrão para o cliente assinar; indicar encarregado.
3. **Retenção:** definir os prazos por tipo de dado (documentos de admissão não aproveitada, ASO, dado de desligado, backups) e **implementar a rotina de eliminação** (hoje existe só a política de 30 dias do teste, sem rotina).
4. **Direitos do titular:** processo documentado de acesso, correção e eliminação, com prazo e responsável.
5. **Subprocessadores** (VPS, Resend, GitHub) listados, com a localização dos dados.
6. **Registro de incidentes** e prazo de comunicação; **RIPD** simples para os fluxos com dado sensível (saúde no DP, dado bancário e PIX, documentos).
7. **Campos reais do candidato e lista real de documentos** (hoje 7 tipos, por suposição): fechar com o primeiro cliente piloto, coletando só o necessário (minimização).
**Pronto quando:** o texto foi revisado por advogado, a rotina de eliminação roda e os documentos estão publicados na landing e no app.
**Decisões do dono:** prazos de retenção; quem é o encarregado; quem redige e quem revisa (advogado).

## Frente 5. Validações do advogado e do contador
**Objetivo:** trocar o selo "Regra em validação" por regra confirmada.
**Entregável:** dois documentos curtos em `docs/validacoes/`, cada um com perguntas objetivas, exemplo numérico e a resposta registrada com data e nome de quem validou.
**Para o advogado:** (1) o tipo da ausência (por exemplo atestado) pode ficar no dossiê do desligamento; (2) desconto de uniforme e de plano de saúde, CLT art. 462 e autorização do colaborador; (3) ponto batido pelo colaborador, Portaria MTP 671/2021 (REP-P, REP-A, atestado do art. 89); (4) o saldo do Ponto deve refletir o aviso prévio; (5) PIX só informativo (chave cifrada) em dados bancários; (6) ex-colaborador: leitura do histórico por 90 dias; (7) texto da política de privacidade e do DPA (frente 4).
**Para o contador:** (1) 5º dia útil; (2) datas de FGTS e da DCTFWeb; (3) aviso de férias, art. 488; (4) compensação do banco de horas; (5) fórmula do DSR sobre horas extras; (6) formato de exportação para a contabilidade (Onvio e Domínio); (7) custo parcial no Início.
**Pronto quando:** cada pergunta tem resposta registrada e o código ou o texto foi ajustado quando a resposta divergiu.
**Decisão do dono:** quem são o advogado e o contador que validam.

## Frente 6. Piloto com 2 a 3 empresas
**Objetivo:** aprendizado com uso real e primeiro faturamento.
**Pré-requisitos:** frente 2 e frente 4 prontas; da frente 3, os itens 5 e 4.
**Tarefas**
1. **Seleção:** 2 a 3 empresas conhecidas, com RH ou DP real, dispostas a dar retorno semanal. Escopo: Starter Pack (Pessoas, Admissão, Férias, Ponto), com Folha e DP como extras só se o cliente os usar.
2. **Condições:** contrato de piloto (prazo de 60 dias, preço de piloto, termos, DPA), definido pelo dono com o advogado.
3. **Implantação assistida:** conta criada pelo terminal (`escritorio:criar`), convite ao administrador, cadastro das pessoas (verificar se há importação por planilha; se não houver, decidir se vira tarefa), admissões reais.
4. **Suporte:** um canal único (e-mail ou WhatsApp) com prazo de resposta combinado; registro de cada pedido em `docs/piloto/`.
5. **Métricas semanais:** contas ativas, usuários ativos, admissões concluídas, pendências resolvidas, erros 5xx, tempo de resposta, pedidos de suporte.
6. **Reunião semanal** de 30 minutos com cada empresa; anotações viram backlog priorizado.
7. **Critério de saída (go ou no-go) ao fim dos 60 dias:** pelo menos 2 das 3 empresas querem continuar pagando, nenhum incidente de dado, nenhuma queda longa, e o suporte cabe na sua agenda.
**Decisões do dono:** quais empresas, preço do piloto, quem dá o suporte.

## Frente 7. Escala: cobrança, autosserviço e tutorial
**Só começa depois do go do piloto.**
**Tarefas**
1. **Cobrança:** gateway (assinatura recorrente), planos e preços, nota fiscal, bloqueio por inadimplência (reaproveitar o 402 do teste encerrado, com outro código).
2. **Cadastro autoatendido:** formulário de criação da conta com o teste de 14 dias, e-mail de boas-vindas, convite automático; limites contra abuso.
3. **Tutorial com dicas (hints), sem checklist** (pedido do dono em 2026-12-19): dicas curtas ancoradas nos elementos da tela, mostradas na primeira visita a cada tela e dispensáveis; botão "Ajuda" que reabre as dicas da tela atual; nada obrigatório e nada bloqueia o uso. Escopo inicial: Início, Pessoas, Admissões, Ponto e Folha. Dicas por papel (ADMIN e ANALISTA) e por módulo contratado. Texto curto, aprovado pelo dono, sem jargão. Acessível por teclado e leitor de tela. **Estado de "já vi":** por usuário, guardado no servidor (assim não reaparece em outro navegador); alternativa mais simples, `localStorage`, com a perda de reaparecer ao trocar de máquina. Métrica: dicas dispensadas e reabertas. Reaproveita a ideia de `docs/IDEIA-TOUR-ONBOARDING.md`.
4. **Material de apoio:** central de ajuda curta e vídeos de 2 minutos por módulo.
5. **Segurança e escala:** teste de carga, revisão de segurança por terceiro, política de suporte e SLA.
**Decisões do dono:** gateway e preços; onde guardar o "já vi" das dicas; escopo da primeira rodada de dicas.

---

## Linha do tempo sugerida (ordem, não datas)
1. Agora: frente 1 (tarefas 1 e 2) e frente 2 (tarefas 1, 4 e 5): custam pouco e protegem tudo o que vem depois.
2. Em paralelo: o dono leva o prompt ao Design (frente 3) e pede os textos à pessoa que redige a LGPD (frente 4).
3. Frente 5 em paralelo, porque as respostas destravam o PIX, os descontos e o dossiê.
4. Frente 6 quando 2 e 4 estiverem prontas e os itens 5 e 4 do front estiverem no ar.
5. Frente 7 depois do go.

## NÃO verificado
Preços e custos de serviços externos, prazos de entrega do Design, disponibilidade de advogado e contador, e se existe importação de pessoas por planilha.
