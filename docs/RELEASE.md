# Runbook de release do praxis.rh

Data de referência: 2026-12-19. Este runbook vale para release de backend e de front. Itens marcados **NAO verificado** não foram executados no ensaio que o escreveu.

## Regras que não mudam

- Nenhum push, merge na `master`, tag, deploy ou troca de flag de produção sem pedido explícito do dono.
- Migration que altera dado de tabela com FORCE ROW LEVEL SECURITY solta e refaz a trava. Ver a lição abaixo.
- Segredo, senha e chave nunca vão para commit, documento ou chat.
- Máquina de desenvolvimento: comandos pesados com `nice -n 19 ionice -c3 taskset -c 0,1`, Jest com `--runInBand`, um arquivo por vez.

## 1. Portões antes do merge na master

Rodar no worktree da branch de release, um por vez. Cada resultado vai para o handoff com data e quem conferiu.

1. **Build TypeScript:** `cd backend && npm run build`.
2. **Lint por pasta:** `npx eslint src/<pasta>`. Não rodar no repositório inteiro: estoura 1 GB de memória.
3. **Prettier:** `npx prettier --check <arquivos alterados>`.
4. **Unit por pasta:** `npx jest --runInBand --testPathPatterns <pasta>`. Não rodar a suíte inteira.
5. **E2E:** um arquivo por vez, em um fuso só (`TZ=America/Sao_Paulo`), só os arquivos tocados pela release.
6. **Ensaio de migration:** `backend/scripts/ensaio-migracao/ensaio-migracao.sh <tag-do-ultimo-release-em-producao>`. Antes, `checar-cobertura.sh <mesma tag>`. Ver o README da pasta.
7. **Imagem Docker:** `docker build --memory 2g -t praxis-rh-backend:<versao> backend` e, para o front, `docker build -f frontend/Dockerfile .` na raiz. **NAO verificado** nesta versão do runbook: o limite de 2 GB ainda não foi testado com o build real.

Só depois dos seis primeiros portões verdes vale a imagem. Teste vermelho: não commitar nem fazer push.

## 2. Merge e tag (com pedido do dono)

1. Merge da `develop` na `master` com `--no-ff`.
2. Tag `vX.Y.Z` na `master`.
3. Push da `master` e da tag, com pedido explícito.

## 3. Backup antes do deploy

1. `docker exec <contêiner-postgres> pg_dump -U <usuario-com-leitura-total> praxis_rh | gzip > pre-vX.Y.Z-<data>.sql.gz`, em `/root/backups/praxis-rh/`.
2. Integridade: `gzip -t <arquivo>` tem que sair sem erro.
3. Contagem: `zcat <arquivo> | grep -c '^COPY '` tem que bater com o número de tabelas do banco.
4. Copiar `.env.production` para `env.production.pre-vX.Y.Z` (sem exibir o conteúdo).

## 4. Build na tag, na VPS

1. Em `/root/praxis-rh-src`: `git status` limpo, `git fetch --tags`, `git checkout vX.Y.Z`.
2. Construir a imagem do backend com a tag nova (`praxis-rh-backend:vX.Y.Z`) e, se houver release de front, a do front.
3. Conferir que a migration nova está dentro da imagem.

## 5. Troca só da imagem

Em `.env.production` da pasta do compose, trocar **só** `BACKEND_IMAGE` (e `FRONTEND_IMAGE` quando for release de front). Não mexer em outra variável.

## 6. Subida

    docker compose -f docker-compose.prod.yml --env-file .env.production up -d

O serviço `migrate` aplica as migrations (`prisma migrate deploy`) e termina; o `backend` só sobe depois.

## 7. Conferências pós-deploy

1. `docker ps`: `migrate` saiu com código 0; `backend` healthy.
2. Migrations: `SELECT count(*) FROM "_prisma_migrations" WHERE finished_at IS NULL OR rolled_back_at IS NOT NULL;` tem que dar 0.
3. Saúde: `/api/saude` responde 200 na porta de entrada.
4. Telas: `/login`, `/inicio` respondem 200.
5. Rotas protegidas sem login (ex.: `/api/usuarios`, `/api/auth/eu`) respondem 401.
6. Logs: `docker compose logs --since 10m backend` sem erro.
7. Registrar em `/root/deploy.log`.

## 8. Rollback

Se o problema aparece depois do `migrate` ter aplicado com sucesso:

1. Voltar `BACKEND_IMAGE` para a imagem anterior (e `FRONTEND_IMAGE` se foi trocada).
2. `docker compose -f docker-compose.prod.yml --env-file .env.production up -d --no-deps backend`.
3. Migration aditiva fica no banco. O backend anterior tem que rodar sobre ela. Conferir antes de declarar o rollback feito.
4. Restaurar o backup só como último recurso, com o dono de acordo.

## 9. Quando o `migrate` falha

A migration falhou: o Prisma registra a migration como falha e nenhuma migration nova sobe enquanto ela não for resolvida (erro P3009 ou P3018).

1. **Restaurar o serviço primeiro.** Subir o backend com a imagem anterior, sem passar pelo `migrate`:
   `BACKEND_IMAGE=<imagem-anterior>` no `.env.production`, depois `docker compose -f docker-compose.prod.yml --env-file .env.production up -d --no-deps backend`.
2. Conferir: backend healthy, `/api/saude` 200, sem erro nos logs.
3. Conferir se a migration falha ficou sem efeito parcial. O DDL do Postgres é transacional; confirmar no banco, não supor.
4. Corrigir a migration no código, com teste no ensaio que reproduz a falha (ver lição abaixo).
5. Marcar a falha como revertida:
   `docker compose -f docker-compose.prod.yml --env-file .env.production run --rm --no-deps migrate npx prisma migrate resolve --rolled-back <nome-da-migration>`
6. Fazer novo release com a correção, passando pelos portões e pelo ensaio.
7. Não reescrever tag já publicada. A tag com a migration quebrada fica no GitHub.

## Lição da v0.6.0 (deploy falhou em 2026-12-19)

A migration `20261227110000_desligamento_processo` fez `UPDATE "Checklist"` e depois uma CHECK nova. `Checklist` tem FORCE ROW LEVEL SECURITY, e a migration roda como dono sem escritório no contexto: o UPDATE não viu nenhuma linha (zero linhas, sem erro) e a CHECK reprovou o dado real. O ensaio da época não tinha linha em `Checklist`, por isso passou.

**Regra:** migration que altera dado de tabela com FORCE RLS **solta a trava** (`ALTER TABLE "X" NO FORCE ROW LEVEL SECURITY`) antes do dado e **refaz** (`FORCE`) depois, na mesma transação. O guard `backend/src/prisma/migracoes-dados-rls.spec.ts` cobra isso no código. A semente do ensaio precisa ter linha em toda tabela que a migration altera.

## NAO verificado nesta versão do runbook

- Execução real dos portões 1 a 5 na máquina de release (não foram rodados por este documento).
- Build de imagem com 2 GB de memória.
- Backup e restauração em produção com o procedimento acima.
- Comandos da VPS (sem acesso executado nesta tarefa).
