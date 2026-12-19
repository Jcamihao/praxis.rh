# Plano: PIX nos dados bancários, release de backend e cron dos testes vencidos

Data: 2026-12-19. Estado: **proposta, nada executado**. Cada parte só roda com o aval do dono (release, deploy, cron e mudança da regra "sem dinheiro" são decisões dele).

Ordem recomendada: **B (release) → C (cron) → A (PIX)**. O PIX não tem migration (ver A.2), então pode sair depois como v0.6.1 sem atrasar o release.

---

## Parte A. PIX nos dados bancários (Folha)

### A.1 Decisão de produto (dono)
Hoje a regra é "a folha calcula, o contador paga": nenhum caminho da Folha admite meio de pagamento. A chave PIX entra **só como dado informativo** do colaborador, igual a banco, agência e conta, para o contador ou o financeiro da empresa usarem fora do sistema. Continua proibido: QR code, código de barras, boleto, digicode, ordem ou instrução de pagamento, estado "paga", rota de pagamento. Aprovar isto muda a regra escrita no `CLAUDE.md` e nos testes.

### A.2 Desenho
- **Sem migration.** Banco, agência e conta já ficam num JSON cifrado (`dadosBancarios`, no mestre da Folha e no `FolhaCandidato`; AAD da linha). `tipoChavePix` e `chavePix` entram no mesmo JSON. Nenhuma coluna nova, então o guard de colunas da Folha não muda. (Confirmar na execução lendo `mestre-dto.ts`, `mestres.service.ts` e o DTO do candidato.)
- **Tipos:** CPF, CNPJ, EMAIL, TELEFONE, ALEATORIA. Validação por tipo no DTO (CPF e CNPJ com dígito verificador; e-mail; telefone com DDD; aleatória = UUID). Chave sem tipo, ou tipo sem chave, é 400.
- **Regra "exige conta ou PIX":** o bloco bancário vale se tiver (banco + agência + conta) **ou** (tipo + chave). Os dois juntos também valem.
- **Onde aparece:** o mesmo caminho do dado bancário atual, sem rota nova: PUT/GET do mestre, passagem do candidato para o mestre (D4 / 16a) e a tela "Dados para folha" do candidato. Nunca em lista, holerite, log, auditoria (só o fato "leu/alterou", como hoje) nem exportação.
- **Privacidade:** a chave PIX é dado pessoal. Cifrada em repouso como o resto do bloco; resposta com `no-store`; leitura só por quem já lê o mestre.

### A.3 Reescrever a regra "sem dinheiro"
- `test/folha-sem-dinheiro.e2e-spec.ts` hoje proíbe a palavra `pix` em todo fonte de `src/folha`. Trocar por: `pix` permitido **só em lista fechada de arquivos** (DTO e serviço do mestre, DTO do candidato) e em **nenhuma** rota, coluna, estado ou módulo; `boleto`, `código de barras`, `digicode`, `qr code`, `transfer`, `pagamento` e afins continuam proibidos em tudo.
- O guard de rotas (`PROIBIDAS`) mantém `pix` proibido em caminho de rota e em coluna.
- Mesma exceção estreita já usada no DP (`dp-sem-dinheiro`, data `pagoEm`): lista nomeada, comentário "aprovado pelo dono em <data>".
- **Atenção:** o `folha-sem-dinheiro` já está **vermelho** na develop por motivo antigo. Primeiro diagnosticar e corrigir a causa (é teste, não regra), depois mexer na regra, em commit separado.
- Atualizar `CLAUDE.md`/docs onde a regra "sem dinheiro" é descrita, e `docs/planos/folha.md`.

### A.4 Testes e passos (TDD)
1. Diagnosticar o vermelho atual de `folha-sem-dinheiro` (commit `fix(folha)` só de teste, se for teste).
2. Teste que falha: DTO aceita/recusa cada tipo de chave (válida, inválida, tipo sem chave, chave sem tipo, só PIX sem conta, nada).
3. DTO e serviço do mestre; passagem do candidato; cifra/decifra do JSON com PIX; resposta sem vazar a chave em lista.
4. Reescrever o guard (lista fechada) e provar com mutante: `pix` numa rota, numa coluna ou num arquivo fora da lista **falha**.
5. e2e: mestre (criar/ler/atualizar), candidato → mestre, RLS entre escritórios, auditoria sem o valor da chave.
6. Revisão sonnet (dado pessoal + regra de produto) com mutantes; minha conferência; commits separados; merge na develop.
7. Front: entra no prompt do Design (campo "Chave PIX" no bloco bancário do mestre e da tela do candidato, com o aviso "informativo, não gera pagamento").

NÃO verificado (antes de começar): onde exatamente o JSON bancário é lido/escrito; se o holerite ou a exportação tocam em `dadosBancarios`.

---

## Parte B. Release de backend (v0.6.0 sugerida)

### B.1 O que sobe
Produção hoje: backend **v0.5.6**, frontend e landing **v0.5.9** (v0.5.7 a v0.5.9 foram só front, direto na master). A `develop` tem, sobre o v0.5.6: Folha com origens por verba, banco de horas, teto de HE; DP fases 3 e 4 (calendário, conferência, indicadores, desligamento assistido, dossiê, correção do `sincronizarAdmissao`); Ponto (registro por exceção, ajuste tardio); conectores; usuários (convite, módulos, padrão negar, reativar, responsáveis, `testeAte`); teste de 14 dias; Starter Pack. Diff `v0.5.6..develop` no backend: dezenas de arquivos; 18 migrations novas.

### B.2 Migrations (18, na ordem)
`20261219120000_pendencia_mestre_incompleto`, `20261219130000_tabela_obrigacoes`, `20261219130000_verba_origens`, `20261219140000_pendencia_obrigacao_vencendo`, `20261220100000_pendencia_folha_atrasada`, `20261220120000_mestre_teto_he`, `20261220121000_pendencia_teto_he`, `20261221120000_ajuste_tardio`, `20261222120000_config_ponto_excecao`, `20261222120000_mestre_banco_horas`, `20261223100000_pendencia_origens_merge`, `20261223120000_dp_calendario_obrigacoes`, `20261223140000_dp_indicador_mes`, `20261224100000_convite_usuario`, `20261225100000_usuarios_admin`, `20261226100000_usuario_modulo`, `20261227100000_teste_ate`, `20261227110000_desligamento_processo`.
Leitura rápida: tabelas e colunas novas (todas com RLS forçada), `MestreFolha.usaBancoDeHoras` com `DEFAULT false`, e cinco trocas do CHECK `PendenciaRegra_origem_check` (DROP + ADD, trava curta). Nada apaga dado. Compatível com o código antigo para rollback (ver B.6). A conferir na execução: grants novos de `UPDATE` no `Usuario` e a policy `login_lookup`/`teste_vencido_lookup` não quebram o login do v0.5.6.

### B.3 Compatibilidade com o front que está no ar (v0.5.9)
- O front lê `modulos` de `GET /auth/eu` (conferido em `sessao.store.ts` e `repositorio-sessao.http.ts` do v0.5.9): o login não devolver `modulos` não quebra.
- Padrão negar (3c): ADMIN e ANALISTA com o mesmo acesso de antes (matriz de 160+ rotas comparada rota a rota).
- Teste de 14 dias: só conta com `testeAte` é bloqueada; nenhuma conta de produção tem. O v0.5.9 não sabe tratar o 402, por isso **não criar conta de teste em produção até o front novo sair**.
- Folha: `origens` por verba é campo novo (aditivo).
- Resposta de `GET /auth/eu` ganha `testeAte` (campo novo).
- **A fazer na execução:** rodar o front v0.5.9 (ou o Playwright) contra o backend novo num ambiente descartável e passar o fluxo de login, Início, Pessoas, Ponto, Folha e DP.

### B.4 Portões antes do merge (todos precisam ficar verdes)
1. `git fetch` e conferir que a `develop` local é a que vale (hoje está à frente do remoto).
2. Backend: `tsc` do build, ESLint, prettier; unit completo em lotes de 4 arquivos; e2e completo um arquivo por vez, **um fuso** (America/Sao_Paulo), em Postgres descartável. Corrigir ou registrar os vermelhos conhecidos (`folha-sem-dinheiro`, `mensageria` com assunto antigo, `pendencias-regra` "cinco leituras concorrentes", `usuarios.e2e` intermitente).
3. **Ensaio com dado real:** restaurar o backup mais recente da produção num Postgres descartável, rodar `prisma migrate deploy` das 18 migrations, subir o backend novo e passar o e2e de fumaça (login, `/auth/eu`, início, pessoas, folha, DP). Esse é o portão mais importante.
4. `docker build` da imagem do backend (hoje não verificado) e subir o contêiner com o `.env.production` de exemplo, sem segredos reais.
5. `npm audit`: triar os 7 altos (corrigir os de produção ou registrar a aceitação).
6. `graphify update .`; varredura de segredos; `git status` e `git diff --stat`.

### B.5 Integração e deploy (só com pedido explícito)
1. **Merge na master:** exige "sim, pode fazer o merge". Decisão: mesclar a `develop` inteira (recomendado; a master vira a develop, o front novo vai junto no código mas **não** é implantado) ou `cherry-pick -x` só do backend (mais trabalho, risco de conflito). Tag `v0.6.0`; push da master e da tag só com pedido.
2. **VPS** (`31.220.104.87`, `/root/infra-vps/apps/praxis-rh`): backup do banco (`pg_dump` gzip em `/root/backups/praxis-rh/pre-v0.6.0-<data>.sql.gz`, integridade conferida) e cópia do `.env.production`; construir `praxis-rh-backend:v0.6.0` em `/root/praxis-rh-src` na tag; trocar só `BACKEND_IMAGE` (o `FRONTEND_IMAGE` fica em v0.5.9); `docker compose -f docker-compose.prod.yml --env-file .env.production up -d`; o serviço `migrate` aplica as 18 migrations.
3. **Variáveis:** conferir `PRAXIS_RH_URL_APP` (links dos convites por e-mail); `PRAXIS_RH_URL_PESQUISA_TESTE` é opcional (só https); `PRAXIS_RH_ADMIN_SENHA` deixou de existir (a conta nasce por convite). Nenhum segredo novo.
4. **Conferir em produção:** migrations 57+18 aplicadas e 0 pendentes; backend `healthy`; sem erro nos logs; `/api/saude`, `/login`, `/inicio`, `/dp`, `/pessoas` = 200; rotas novas sem login = 401; `GET /usuarios/responsaveis` sem login = 401; login real do dono; um ADMIN e um ANALISTA existentes continuam entrando.
5. **Pós:** merge da master de volta na develop; handoff; apagar branches só a pedido.

### B.6 Rollback
Voltar `BACKEND_IMAGE` para `v0.5.6` e `up -d backend`. As migrations **não voltam sozinhas**: são aditivas e o v0.5.6 funciona com elas (as colunas e tabelas novas são ignoradas). Só se uma migration falhar no meio: restaurar o `pre-v0.6.0-*.sql.gz` (parar o backend antes). Ensaiar a restauração no passo B.4.3.

### B.7 NÃO verificado (hoje)
Imagem Docker do backend atual; migrations sobre dado real de produção; front v0.5.9 contra o backend novo; suíte e2e completa; outros fusos; envio real de e-mail (Resend) dos novos convites e avisos.

---

## Parte C. Cron diário de `escritorio:testes-vencidos`

### C.1 O que faz
Avisa por e-mail o ADMIN de cada conta cujo teste de 14 dias venceu (uma vez por conta, controle contra repetição) e imprime só contagens. Código de saída 1 se **nenhum** aviso saiu quando havia contas a avisar. Roda como o papel do job (GUC `app.job_testes_vencidos`), limite de 200 contas por execução.

### C.2 Pré-requisitos
- Parte B concluída (migration `teste_ate` e policy do job aplicadas).
- `PRAXIS_RH_URL_APP` e as chaves do Resend já presentes no `.env.production` (o e-mail usa o mesmo transporte dos convites).
- Fuso do servidor conferido (`timedatectl`); o aviso é por data civil de São Paulo dentro do código, o cron só decide a hora.

### C.3 Desenho
- **Quando:** 1 vez por dia, 09:00 (horário de São Paulo). Sem contas em teste, a execução termina em segundos sem enviar nada.
- **Como:** crontab do root na VPS, com trava de execução dupla:
  `0 9 * * * flock -n /tmp/praxis-testes-vencidos.lock sh -c 'cd /root/infra-vps/apps/praxis-rh && docker compose -f docker-compose.prod.yml --env-file .env.production exec -T backend npm run escritorio:testes-vencidos' >> /var/log/praxis-rh-testes-vencidos.log 2>&1`
- **Log:** só contagens (o comando não imprime e-mail nem token); rotação semanal por `logrotate` (4 semanas).
- **Alerta:** se o código de saída for 1, o log marca `FALHOU`; avisar o dono por e-mail (script de 3 linhas com o mesmo transporte, sem segredo no crontab). Escolha do dono: aviso por e-mail ou conferência manual no log.

### C.4 Ensaio e ativação (só com pedido)
1. Conferir que `npm` existe na imagem de produção e que `dist/ferramentas/testes-vencidos.js` está lá.
2. Rodar uma vez à mão no contêiner: sem contas vencidas, deve imprimir `0` e sair com 0.
3. Ensaio com conta vencida **só no ambiente descartável** (não criar conta de teste em produção antes do front novo).
4. Instalar a linha do crontab; conferir no dia seguinte o log e o código de saída.

### C.5 Rollback
Comentar a linha do crontab. Nada no banco muda além do controle de repetição (`testeAvisadoEm`).

### C.6 NÃO verificado
Envio real pelo Resend; cron na VPS (não existe); fuso do servidor; `npm` dentro da imagem de produção.

---

## Decisão que falta do dono
Aprovar a mudança da regra "sem dinheiro" para permitir a chave PIX só como dado informativo cifrado (Parte A), com a lista fechada de arquivos descrita em A.3.
