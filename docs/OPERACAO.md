# Operação mínima do praxis.rh

Data de referência: 2026-12-19. Escopo: frente 2 do plano (`docs/superpowers/plans/2026-12-19-prontidao-comercial.md`).

**Estado:** scripts prontos e provados em Postgres descartável local. **Nada foi instalado na VPS.** O dono instala depois, seguindo a seção 2.

## 1. O que existe

| Arquivo | Faz | Variáveis principais (padrão) |
|---|---|---|
| `ops/backup/backup-diario.sh` | `pg_dump | gzip` do banco, confere, guarda 14 diários e 8 semanais (cópia de domingo), copia para fora se configurado. Usa `flock`. | `PG_CONTAINER` (praxis-rh-postgres-1), `PG_USUARIO` (postgres), `PG_BANCO` (praxis_rh), `DESTINO_LOCAL` (/root/backups/praxis-rh), `DESTINO_REMOTO_COMANDO` (vazio = só local), `TRAVA` |
| `ops/backup/verificar-dump.sh` | `gzip -t`, contagem de `COPY public` (>0) e a linha final `PostgreSQL database dump complete`. Usado pelo backup e pelo teste de restauração. | — |
| `ops/backup/testar-restauracao.sh <arq>` | Sobe Postgres 16 descartável (512 MB, 0,5 CPU, porta livre conferida), cria papéis e banco com `docker/initdb`, restaura, confere e remove tudo. Grava `restauracoes.log`. | `PORTA` (automática), `IMAGEM_POSTGRES`, `RESTAURACOES_LOG` |
| `ops/monitor/checar-saude.sh` | HTTP 200 de `/api/saude`, disco (>80%) da pasta de backup e da raiz, containers `healthy`, idade do último diário (>26 h). Anti-spam de 6 h por problema. | `URL_SAUDE`, `PASTA_BACKUP`, `CONTAINERES`, `LIMITE_DISCO`, `IDADE_MAX_BACKUP_H`, `ESTADO_DIR` (/var/lib/praxis-ops), `SILENCIO_S` (21600) |
| `ops/monitor/alertar.sh <assunto> <msg>` | Sempre grava em `/var/log/praxis-ops.log`. Envia por Telegram se o token e o chat existirem (o token vai ao `curl` por `--config -`, nunca na linha de comando; formato do token validado). O arquivo de canal é lido linha a linha, sem `source`. Sem canal: só loga e sai 0. | `PRAXIS_OPS_ENV` (/etc/praxis-ops.env, exige 600), `PRAXIS_OPS_LOG` |
| `ops/monitor/praxis-ops.env.exemplo` | Modelo do arquivo de canal (nomes e valores vazios). | — |
| `ops/jobs/docker-compose.jobs.yml` | Serviço `jobs` (perfil `jobs`, papel dono, `restart: no`) para o teste de 14 dias. | `PRAXIS_OWNER_PASSWORD`, `PRAXIS_RH_RESEND_API_KEY`, `PRAXIS_RH_MENSAGERIA_DE`, `PRAXIS_RH_URL_APP`, `PRAXIS_RH_URL_PESQUISA_TESTE` (opcional) |
| `ops/jobs/cron-testes-vencidos.sh` | Roda o job com `flock`, grava log com data, alerta se o código for diferente de 0. | `PRAXIS_APP_DIR` (/root/infra-vps/apps/praxis-rh), `LOG_ARQUIVO`, `TRAVA` |
| `ops/config/crontab.exemplo` | Backup 03:00 UTC; monitor a cada 5 min; testes vencidos 12:00 UTC (09:00 em São Paulo). | — |
| `ops/config/logrotate-praxis.conf` | Semanal, 4 rotações, comprimido. | — |
| `ops/config/daemon.json.exemplo` | Rotação de log dos contêineres (10 MB x 5). **Não aplicar agora** (seção 9). | — |
| `ops/testes/rodar.sh`, `lib.sh`, `mutantes.sh` | Provas repetíveis (Postgres descartável, tudo removido no fim) e injeção de defeitos nos scripts. Ver seção 11. | `OPS_DIR`, `PG_TESTE_CONTAINER` |

O job de testes vencidos não precisa de `PRAXIS_RH_MASTER_KEY`: rodou sem ela na prova.

## 2. Instalação na VPS (passo a passo, NÃO executado)

1. Conferir os nomes dos contêineres: `docker ps --format '{{.Names}}'`. Esperado: `praxis-rh-backend-1`, `praxis-rh-postgres-1`, `praxis-rh-frontend-1`.
2. Atualizar o clone de `/root/praxis-rh-src` para a release que contém `ops/` (conferir `git status` limpo antes).
3. Criar as pastas de backup: `install -d -m 700 /root/backups/praxis-rh/diario /root/backups/praxis-rh/semanal`.
4. Criar o arquivo de canal: `install -m 600 /root/praxis-rh-src/ops/monitor/praxis-ops.env.exemplo /etc/praxis-ops.env` e preencher no servidor. Nunca no repositório.
5. Copiar o override do job: `cp /root/praxis-rh-src/ops/jobs/docker-compose.jobs.yml /root/infra-vps/apps/praxis-rh/`.
6. Primeiro backup manual: `PG_CONTAINER=praxis-rh-postgres-1 DESTINO_LOCAL=/root/backups/praxis-rh /root/praxis-rh-src/ops/backup/backup-diario.sh`. Depois, `ops/backup/testar-restauracao.sh` sobre o arquivo gerado.
7. Conferir o fuso do servidor (`timedatectl`: precisa ser UTC; senão ajustar as horas) e os caminhos do `crontab.exemplo`; colar com `crontab -e` (root).
8. Logrotate: `cp /root/praxis-rh-src/ops/config/logrotate-praxis.conf /etc/logrotate.d/praxis-rh` e `logrotate -d /etc/logrotate.d/praxis-rh` para testar sem aplicar.
9. Não mexer em `/etc/docker/daemon.json` agora (seção 9).

## 3. Como conferir

- Backups: `ls -l /root/backups/praxis-rh/diario` (arquivos com permissão 600).
- Último teste de restauração: `tail -n 5 /root/backups/praxis-rh/restauracoes.log`.
- Alertas: `tail -n 20 /var/log/praxis-ops.log`.
- Teste de 14 dias: `tail -n 5 /var/log/praxis-rh-testes-vencidos.log` (só contagens).
- Monitor: `/var/log/praxis-rh-monitor.log` (vazio = sem problema).

## 4. Como restaurar de verdade (último recurso, com o dono de acordo)

1. Escolher o arquivo e rodar `testar-restauracao.sh` nele. Só seguir se der `RESTAURACAO OK`.
2. Guardar o estado atual, mesmo quebrado: `docker exec praxis-rh-postgres-1 pg_dump -U postgres praxis_rh | gzip > /root/backups/praxis-rh/pre-restauracao-AAAA-MM-DD.sql.gz`.
3. Parar a entrada: `docker compose -f docker-compose.prod.yml --env-file .env.production stop backend frontend`.
4. Recriar o banco: `DROP DATABASE praxis_rh` e `CREATE DATABASE praxis_rh OWNER praxis_rh_owner` (como `postgres`, no contêiner).
5. Devolver o acesso de conexão ao papel do app (o dump não traz privilégio de banco): `GRANT CONNECT ON DATABASE praxis_rh TO praxis_rh_app`.
6. Restaurar: `gzip -dc <arquivo> | docker exec -i praxis-rh-postgres-1 psql -v ON_ERROR_STOP=1 -q -U postgres -d praxis_rh`.
7. Subir: `docker compose -f docker-compose.prod.yml --env-file .env.production up -d backend frontend`. Se o backup for de schema anterior ao código, rodar antes o `migrate` com a imagem da release.
8. Conferir: `/api/saude` com 200, login de teste, logs sem erro. Registrar em `/root/deploy.log`.

**NAO verificado:** os passos 4 a 6 em produção. A prova cobriu a restauração em contêiner novo, sem `DROP DATABASE`.

## 5. RPO e RTO

- **RPO (dado que pode se perder):** até 24 h com 1 backup diário (plano: 03:00 UTC).
- **RTO (tempo para voltar):** NAO verificado. Medir numa restauração real no servidor (tempo do dump, do restore e da subida).
- DECIDIDO (dono, 2026-12-19): 1 backup por dia no início. Rever depois do piloto: 2 por dia (03:00 e 15:00 UTC) reduziriam a perda máxima para cerca de 12 h, com mais espaço em disco.

## 6. Chave mestra e segredos

**Sem `PRAXIS_RH_MASTER_KEY` os dados cifrados não voltam**, mesmo com o backup íntegro. Hoje ela está no `.env.production` da VPS. A cópia de recuperação deve ficar **fora da VPS e fora do backup do banco** (o dump não contém a chave). Nunca no repositório, em chat ou em documento.

DECIDIDO (dono, 2026-12-19): a cópia da chave mestra fica no gerenciador de senhas do dono, fora da VPS.

Inventário (só nomes):

| Nome | Para que serve | Efeito de perda |
|---|---|---|
| `PRAXIS_RH_MASTER_KEY` | Cifra dados sensíveis | Dados cifrados irrecuperáveis |
| `PRAXIS_RH_JWT_SECRET` | Assina sessões | Perda ou troca derruba todos os logins |
| `PRAXIS_RH_RESEND_API_KEY` | Envio de e-mail | E-mails param |
| `POSTGRES_PASSWORD` | Superusuário do contêiner | Administração do banco |
| `PRAXIS_OWNER_PASSWORD` | Papel dono (migrate, job) | Migrations e job param |
| `PRAXIS_APP_PASSWORD` | Papel do app (runtime, sujeito a RLS) | Backend não conecta |
| `TELEGRAM_BOT_TOKEN` | Alerta (`/etc/praxis-ops.env`, 600) | Alertas param |

Rotação, em alto nível (cadência: DECISAO PENDENTE DO DONO; sugestão: anual e a qualquer suspeita de vazamento):
- JWT: trocar, reiniciar o backend. Todos os logins caem; avisar antes.
- Resend: criar chave nova, trocar no `.env.production`, subir backend e jobs, revogar a antiga.
- Senhas de banco: `ALTER ROLE` em janela, atualizar `.env.production`, recriar backend, migrate e jobs.
- Telegram: revogar no BotFather e trocar em `/etc/praxis-ops.env`.
- Chave mestra: **não rotacionar** sem plano de re-cifragem. NAO verificado: não há rotina de troca de chave no código (ver `backend/src/criptografia/criptografia.service.ts`).

## 7. npm audit (tarefa própria)

- 8 achados transitivos (CLI do Prisma, `minio`, `stream-json`), segundo o plano de 2026-12-19. **NAO verificado nesta entrega:** não rodei `npm audit` (envia a árvore de dependências ao registro npm).
- A correção pede Prisma 7 e outra versão do `minio`. Avaliar em branch própria, com o ensaio completo (`backend/scripts/ensaio-migracao/ensaio-migracao.sh`).

## 8. Decisões pendentes do dono

1. ADIADO (dono, 2026-12-19, "deixa na vps mesmo"; antes a recomendação era bucket): por ora o backup fica só na VPS. Opção futura recomendada: destino da cópia fora da VPS = armazenamento de objetos (bucket) com conta separada da VPS, ligado por `DESTINO_REMOTO_COMANDO` (ex.: `rclone`). Falta escolher o provedor e criar a conta e as credenciais (o dono, fora do repositório).
2. DECIDIDO (dono, 2026-12-19): canal de alerta = Telegram (já implementado). Falta criar o bot e o chat e gravar `TELEGRAM_BOT_TOKEN` e `TELEGRAM_CHAT_ID` em `/etc/praxis-ops.env` (600) na VPS.
3. DECIDIDO (dono, 2026-12-19): frequência = 1 backup por dia no início (perda máxima de 24 h); rever depois do piloto. Isto substitui a recomendação de 2 por dia da seção 5.
4. DECIDIDO (dono, 2026-12-19): a cópia da chave mestra fica no gerenciador de senhas do dono, fora da VPS e fora do repositório. Falta o dono guardar a chave (seção 6).
5. DECISAO PENDENTE DO DONO: horário combinado para derrubar o backend de propósito e testar o alerta de queda (critério "pronto quando" da frente 2).

## 9. Daemon do Docker (não aplicar agora)

`ops/config/daemon.json.exemplo` limita o log dos contêineres. Se já existir `/etc/docker/daemon.json`, mesclar as chaves em vez de substituir o arquivo. Aplicar exige reiniciar o daemon do Docker e **recriar os contêineres** (só contêiner novo pega a configuração). Fazer numa janela, depois de um backup e do teste de restauração.

## 10. Limites e NAO verificado

- `shellcheck` não está instalado nesta máquina. **NAO verificado.** Feito `bash -n` nos seis scripts. `logrotate -d` só leu a configuração sem erro de sintaxe (sem logs na máquina de teste); a rotação real **NAO foi verificada**. `copytruncate` foi escolhido porque cada execução reabre o arquivo com `>>`.
- Os scripts não foram executados como root nem com os papéis de arquivo reais da VPS (dono root e modo 600 do `/etc/praxis-ops.env`): **NAO verificado**. O fuso UTC do servidor também **NAO foi verificado** (conferir com `timedatectl`).
- Execução na VPS, cron real (`crond`) e alerta real pela rede: **NAO verificado**. O cron e o Telegram foram testados com `docker` e `curl` de mentira.
- `docker compose run` real com o Postgres do compose de produção: **NAO verificado**. Validado com `docker compose config` e com `docker run` equivalente.
- Dia de domingo real: a cópia semanal foi testada com `OPS_DIA_DA_SEMANA=7`.
- `ensaio-migracao.sh` não foi rodado direto (o worktree não tem `node_modules`). Os mesmos passos foram refeitos com a imagem e deram 8 de 8 verificações OK.
- Monitor externo de `/api/saude` a cada minuto (item 4 do plano): **NAO feito.** Depende de serviço contratado pelo dono.
- Item 6 do plano (conferir que logs não guardam dado pessoal): **NAO feito.**
- Healthcheck do frontend: a imagem de produção não tem. O monitor checa o frontend só como `running`. Recomendação: criar healthcheck (fora desta entrega).

## 11. Provas desta entrega (2026-12-19)

Executadas pelo subagente (Claude Haiku 5.5) em Postgres 16 descartável, com `--memory 512m --cpus 0.5`. Conferência independente do agente principal: **pendente**.

**Revisão de segurança (Claude Sonnet 5.5, 2026-12-19):** defeitos achados e corrigidos: (1) `jobs.yml` entregava string vazia para `PRAXIS_RH_MENSAGERIA_DE`/`URL_APP` quando ausentes do `.env.production` (o código usa `??`, então o remetente e o link do e-mail ficariam vazios); agora usa repasse sem valor; (2) `cron-testes-vencidos.sh` sem `-T` no `docker compose run` (risco de falha sem TTY no cron); (3) `checar-saude.sh` alertava container em `starting`; (4) `backup-diario.sh` sem `set -E` (erro dentro de função saía sem alerta), sem validação de `MANTER_*` (0 apagaria tudo), cópia semanal não atômica, comando remoto sujeito a expansão de curingas, sobras `.tmp-dump-*` de `kill -9` nunca limpas; (5) `verificar-dump.sh` aceitava dump sem a linha final; (6) `alertar.sh` não validava o formato do token, o dono do arquivo de canal, aspas e CRLF.

Provas repetíveis: `bash ops/testes/rodar.sh` (Postgres descartável, ~45 s; 101 verificações, 0 falhas em 2026-12-19). Mutantes: `bash ops/testes/mutantes.sh [nome...]` (17 defeitos injetados um por vez: 17 mortos, 0 sobreviventes, 0 equivalentes; `sem-gzip-t` só é pego pela mensagem exata, porque a checagem da linha final cobre o mesmo defeito por outro caminho).

- Banco de prova: migrado até a tag `v0.5.6`, semeado com `semente.sql`, migrado até o HEAD. 75 migrations, 62 tabelas, 8 de 8 verificações do ensaio OK.
- (a) Backup: exit 0; arquivo 600; `gzip -t` OK; 62 linhas `COPY public`.
- (b) Restauração: `RESTAURACAO OK tabelas=62 migrations=75 escritorios=1 usuarios=1 tabelas_force_rls=59`. A origem também tem 59 tabelas com FORCE.
- (c) Mutantes:
  - Dump cortado ao meio: `testar-restauracao.sh` sai 1 com `FALHA:dump-invalido:gzip-invalido`; `verificar-dump.sh` sai 1.
  - Dump com RLS sem FORCE (`NO FORCE` acrescentado): `FALHA:rls-sem-force:1`, exit 1.
  - Container inexistente: exit 1, alerta gravado no log, nenhum arquivo novo, nenhum `.tmp` sobrando.
  - Retenção: 14 diários e 8 semanais no fim. `nao-apagar.txt` sobreviveu nas duas pastas. Na segunda execução, com 15 diários, o mais antigo (2026-11-01) foi removido.
  - Cópia remota falhando (`/bin/false`): exit 1, dump local mantido, alerta gravado.
- (d) Monitor, com `URL_SAUDE` fora do ar: 1ª execução alerta; 2ª (dentro de 6 h) não repete; com estado de 7 h atrás, repete. Container ausente: alerta e exit 1.
- (e) `bash -n` nos seis scripts: OK. `shellcheck`: NAO verificado (ausente).
- Alerta com `curl` de mentira: token não aparece no log; arquivo com permissão 644 é ignorado com aviso; falha do `curl` sai 1; sem canal sai 0.
- Cron de testes vencidos com `docker` de mentira: código 0 e 3 registrados no log; alerta só no código 3.
- Job `jobs`: `docker compose config` válido; o serviço só aparece com `--profile jobs`; `restart: no`; depende de `postgres`. Sem chave de envio: `vencidas=1 avisadas=0 falhas=1`, exit 1. Com servidor HTTP falso no lugar do Resend: `vencidas=1 avisadas=1`, exit 0; segunda execução `vencidas=0`, exit 0.

## 12. Tabelas legais de cada ano

A folha lê INSS, IRRF, salário mínimo e salário-família do banco (tabela `TabelaLegal`), nunca do código. Sem tabela da competência, o cálculo para com 422 (`A tabela legal desta competencia ainda nao foi carregada. Fale com o suporte.`). Tabela errada não se edita: carrega-se nova vigência por migration do dono.

**Fontes oficiais por tipo** (nunca copiar de site secundário):

| Tipo (`tipo`) | Fonte |
|---|---|
| `INSS` | portaria interministerial MPS/MF do ano |
| `IRRF_MENSAL` | lei vigente (tabela progressiva e redutor) |
| `MINIMO` | decreto do salário mínimo |
| `SALARIO_FAMILIA` | portaria do ano |

**Passos**

1. Obter os valores na fonte oficial acima e anotar número da portaria/lei em `fonte`.
2. Montar um JSON por tipo e vigência (uma tabela por arquivo). Exemplos FALSOS abaixo.
3. Validar sem gravar: `npm run tabelas:carregar -- --arquivo <caminho.json> --dry-run`. Saída: tipo, datas, contagem de faixas e `gravaria`.
4. Carregar na VPS pelo serviço `jobs` (`ops/jobs/docker-compose.jobs.yml`, papel dono). A imagem precisa ser a da release com estes comandos:

   ```
   docker compose -f docker-compose.prod.yml -f docker-compose.jobs.yml --env-file .env.production --profile jobs run --rm -v /root/tabelas:/tabelas:ro jobs npm run --silent tabelas:carregar -- --arquivo /tabelas/inss-2027.json
   ```

5. Conferir cobertura: o mesmo comando com `npm run --silent tabelas:conferir -- --dias 90`. Saída 1 = aviso: a cobertura de hoje acaba em até N dias sem sucessora (ou já acabou).
Regras do comando: nunca UPDATE nem DELETE; repetir a mesma tabela dá `ja carregada` (saída 0); vigência sobreposta ou de mesmo início com conteúdo diferente é recusada (saída 1, nada gravado). Erro de uso = saída 2.

**Exemplos FALSOS: EXEMPLO FALSO, NAO USAR** (valores ficticios, só para mostrar o formato)

```json
{
  "tipo": "MINIMO",
  "de": "2099-01-01",
  "ate": "2099-12-31",
  "parametros": { "valor": 100000 },
  "faixas": [],
  "fonte": "EXEMPLO FALSO, NAO USAR"
}
```

```json
{
  "tipo": "INSS",
  "de": "2099-01-01",
  "ate": "2099-12-31",
  "parametros": { "teto": 900000 },
  "faixas": [
    { "ordem": 1, "ateCentavos": 100000, "aliquotaBps": 100, "deducaoCentavos": 0 },
    { "ordem": 2, "ateCentavos": null, "aliquotaBps": 200, "deducaoCentavos": 1000 }
  ],
  "fonte": "EXEMPLO FALSO, NAO USAR"
}
```

**NAO verificado**

- Valores de 2027 (estado em 27/12/2026): `MINIMO` e `IRRF_MENSAL` já têm fonte oficial e estão montados em `tabelas/2027/minimo.json` e `tabelas/2027/irrf-mensal.json` (Decreto 13.219/2026, de 23/12/2026, mínimo R$ 1.743,00; IRRF: tabela da Lei 11.482/2007 + redutor da Lei 15.270/2025 seguem valendo, sem lei nova). Os dois passaram no `--dry-run` contra banco real (27/12/2026). `INSS` e `SALARIO_FAMILIA` de 2027 AINDA SEM ATO PUBLICO (previsao: portaria interministerial em janeiro/2027); montar os JSONs so com a portaria publicada, nunca com previsao de INPC.
- Em 2026-12-19, `tabelas:conferir` já acusa o seed 2026 (termina 2026-12-31) sem sucessora: é o aviso certo, falta fechar INSS e salario-familia de 2027 e carregar os quatro no produção.
- Serviço `jobs` na VPS: não testado com a imagem nova; o teste foi a CLI contra Postgres descartável.

## 13. Cobranca manual do piloto

Enquanto o gateway nao existe, o dono cobra fora do sistema e registra no CLI. A nota fiscal e emitida pelo dono fora do sistema. Todo comando exige `--escritorio <uuid>` e usa o papel dono (`DATABASE_URL_OWNER`). Saida: so ids, competencia e situacao.

```
npm run escritorio:assinatura -- criar --escritorio "<uuid>" --plano "<plano>" [--situacao ATIVA|TESTE]
npm run escritorio:assinatura -- fatura --escritorio "<uuid>" --competencia AAAA-MM --valor-centavos <inteiro> --vencimento AAAA-MM-DD [--url-pagamento "https://..."]
npm run escritorio:assinatura -- paga --escritorio "<uuid>" --competencia AAAA-MM [--em AAAA-MM-DD]
npm run escritorio:assinatura -- cancelar-fatura --escritorio "<uuid>" --competencia AAAA-MM --motivo "<texto>"
npm run escritorio:assinatura -- cancelar-assinatura --escritorio "<uuid>" --motivo "<texto>" [--ate AAAA-MM-DD]
npm run escritorio:assinatura -- cortesia --escritorio "<uuid>" --competencia AAAA-MM --novo-vencimento AAAA-MM-DD --motivo "<texto>"
```

- Codigos de saida: 0 ok (inclui `paga` repetido); 2 uso ou valor invalido; 3 recusado sem alterar nada (ja existe, fatura nao esta em aberto, cortesia fora de prazo); 1 erro inesperado.
- A regua usa o vencimento: dias 0-1 aviso; 2-4 somente leitura; 5 ou mais bloqueio. `paga` libera a conta; o acesso muda em ate 60 s (cache de fatos da API).
- O motivo e obrigatorio, mas ainda nao e gravado: a trilha de auditoria nao tem campo para ele (decisao pendente).
- Valor em centavos: 9900 = R$ 99,00. Nunca registre URL de pagamento com dado pessoal.
