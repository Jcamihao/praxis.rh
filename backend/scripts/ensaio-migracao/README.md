# Ensaio de migration

Aplica as migrations de uma tag antiga, semeia dado realista, aplica as migrations do HEAD e confere o resultado. Serve para pegar migration que quebra com dado de verdade antes da produção (lição da v0.6.0: o ensaio não tinha linha em `Checklist`, tabela com FORCE ROW LEVEL SECURITY, e a migration passou no ensaio e falhou na VPS).

## Arquivos

- `ensaio-migracao.sh <tag-base> [porta]`: roda o ensaio inteiro. Sobe um Postgres 16 descartável (`--memory 512m --cpus 0.5`) em porta livre, aplica as migrations da tag com o papel dono, roda `semente.sql` como superuser com `session_replication_role = replica`, aplica as migrations do HEAD, confere contagens e roda `verificacoes.sql`. Remove o contêiner e confirma a porta livre ao sair (mesmo em falha). Código de saída 1 em qualquer falha. Não imprime senha.
- `checar-cobertura.sh <tag-base> [semente.sql]`: lista as tabelas alteradas (`ALTER TABLE`, `UPDATE`, `DELETE FROM`) pelas migrations posteriores à tag e falha se alguma não tiver `INSERT INTO "X"` na semente. Tabela criada pela própria migration nova fica isenta. O ensaio roda essa checagem antes de subir o banco.
- `semente.sql`: dado de teste (ids fixos, valores válidos para as CHECKs da tag-base).
- `semente-pos.sql` (opcional): linhas de tabelas que só existem depois das migrations do HEAD. Roda como superuser, com as FKs ligadas, no PASSO 4a (depois do migrate do HEAD). Exercita as FKs e CHECKs da tabela nova; as verificações dela ficam em `verificacoes.sql`. Hoje cobre `DescontoFolha`.
- `verificacoes.sql`: asserts pós-migração. Cada SELECT devolve `OK:<nome>` ou `FALHA:<nome>`.

## Uso

    backend/scripts/ensaio-migracao/ensaio-migracao.sh v0.5.6

Precisa de `backend/node_modules` no worktree (`npm ci` e `npx prisma generate`) e do Docker.

## Como atualizar a semente a cada release

1. Ao criar migration que faz `ALTER`, `UPDATE` ou `DELETE` em tabela já existente, adicione em `semente.sql` ao menos uma linha realista dessa tabela, com valores que passem nas CHECKs.
2. Se a tabela tem FORCE ROW LEVEL SECURITY, a migration precisa soltar a trava (`NO FORCE`) antes do dado e refazer (`FORCE`) depois, na mesma transação. O guard `backend/src/prisma/migracoes-dados-rls.spec.ts` cobra isso.
3. Se a migration cria CHECK ou FK que depende de dado, a linha da semente tem que violar a regra antiga e cumprir a nova, para o ensaio pegar o problema.
4. Confira com `checar-cobertura.sh <tag-do-ultimo-release>`. Ele tem que passar.
5. Rode o ensaio com a tag do último release em produção. Ele tem que passar.

## Limites

- A semente cobre o que foi citado acima. Tabela nova sem alteração em tabela antiga não precisa de linha na `semente.sql` (o checador a isenta), mas deve ganhar linha em `semente-pos.sql` e asserts em `verificacoes.sql` quando tem CHECK, FK composta ou grants por coluna.
- Não substitui o teste de volume: dado de produção pode ter valores que a semente não tem.
