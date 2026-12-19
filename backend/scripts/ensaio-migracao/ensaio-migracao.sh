#!/usr/bin/env bash
# Ensaio de migration: aplica as migrations da tag-base, semeia dado realista, aplica as migrations
# do HEAD e confere o resultado. Sobe e remove um Postgres descartavel. Nao imprime senha.
# Uso: ensaio-migracao.sh <tag-base> [porta]
set -euo pipefail

TAG="${1:?uso: ensaio-migracao.sh <tag-base> [porta]}"
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RAIZ="$(cd "$DIR/../../.." && pwd)"
BACKEND="$RAIZ/backend"
PRISMA="$BACKEND/node_modules/.bin/prisma"
CONT="praxis-rh-ensaio-$$"
TMP="$(mktemp -d)"
PORTA="${2:-}"

porta_livre() {
  ! ss -ltn | awk '{print $4}' | grep -qE "[:.]$1$"
}

cleanup() {
  local rc=$?
  docker rm -f "$CONT" >/dev/null 2>&1 || true
  rm -rf "$TMP"
  if porta_livre "$PORTA"; then
    echo "OK:porta-livre:$PORTA"
  else
    echo "FALHA:porta-ainda-ocupada:$PORTA"
    rc=1
  fi
  exit "$rc"
}
trap cleanup EXIT

falha() {
  echo "FALHA:$1"
  if [[ -n "${2:-}" && -f "$2" ]]; then
    grep -E 'violates|failed|rror|Migration' "$2" | sed "s#${OWNER_PW:-@@}#***#g" | head -6
  fi
  exit 1
}

if [[ -z "$PORTA" ]]; then
  for candidata in $(seq 15440 15600); do
    if porta_livre "$candidata"; then PORTA="$candidata"; break; fi
  done
fi
porta_livre "$PORTA" || falha "porta-ocupada:$PORTA"

senhas="$(grep -o "PASSWORD '[^']*'" "$RAIZ/docker/initdb/01-roles.sql" | sed "s/PASSWORD '//;s/'$//")"
OWNER_PW="$(sed -n 1p <<<"$senhas")"
[[ -n "$OWNER_PW" ]] || falha "senha-do-papel-owner-nao-encontrada"
URL_OWNER="postgresql://praxis_rh_owner:$OWNER_PW@127.0.0.1:$PORTA/praxis_rh"

migrar() {
  (cd "$BACKEND" && DATABASE_URL="$URL_OWNER" DATABASE_URL_OWNER="$URL_OWNER" \
    "$PRISMA" migrate deploy --schema "$1") >"$TMP/migrate.log" 2>&1
}

contagens() {
  local sql="" tabela
  while read -r tabela; do
    sql+="SELECT '$tabela', count(*) FROM \"$tabela\" UNION ALL "
  done < <(grep -oP 'INSERT INTO "\K[^"]+' "$DIR/semente.sql" | sort -u)
  docker exec "$CONT" psql -At -F ' ' -U postgres -d praxis_rh -c "${sql% UNION ALL }"
}

echo "PASSO 0: cobertura da semente"
"$DIR/checar-cobertura.sh" "$TAG" || falha "cobertura-da-semente"

echo "PASSO 1: sobe Postgres descartavel na porta $PORTA"
docker run -d --rm --name "$CONT" --memory 512m --cpus 0.5 -p "127.0.0.1:$PORTA:5432" \
  -e POSTGRES_PASSWORD=x -v "$RAIZ/docker/initdb:/docker-entrypoint-initdb.d:ro" \
  postgres:16-alpine >/dev/null
for _ in $(seq 1 90); do
  if docker exec "$CONT" pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1 &&
     docker exec "$CONT" psql -U postgres -d praxis_rh -tAc 'SELECT 1' >/dev/null 2>&1; then
    break
  fi
  sleep 1
done
docker exec "$CONT" psql -U postgres -d praxis_rh -tAc 'SELECT 1' >/dev/null 2>&1 || falha "banco-nao-subiu"

echo "PASSO 2: migrations da tag $TAG"
git -C "$RAIZ" archive "$TAG" backend/prisma | tar -x -C "$TMP"
migrar "$TMP/backend/prisma/schema.prisma" || falha "migrate-da-tag" "$TMP/migrate.log"

echo "PASSO 3: semente (superuser, FKs puladas)"
{ echo 'SET session_replication_role = replica;'; cat "$DIR/semente.sql"; } |
  docker exec -i "$CONT" psql -q -v ON_ERROR_STOP=1 -U postgres -d praxis_rh >"$TMP/semente.log" 2>&1 ||
  falha "semente" "$TMP/semente.log"
contagens >"$TMP/antes.txt"

echo "PASSO 4: migrations do HEAD"
migrar "$BACKEND/prisma/schema.prisma" || falha "migrate-do-head" "$TMP/migrate.log"
contagens >"$TMP/depois.txt"

if [[ -f "$DIR/semente-pos.sql" ]]; then
  echo "PASSO 4a: semente pos-HEAD (superuser, FKs ligadas)"
  docker exec -i "$CONT" psql -q -v ON_ERROR_STOP=1 -U postgres -d praxis_rh <"$DIR/semente-pos.sql" \
    >"$TMP/semente-pos.log" 2>&1 || falha "semente-pos" "$TMP/semente-pos.log"
fi

echo "PASSO 4b: job pessoas:cifrar-email (dry-run, depois real) e prova de zero @"
ESCRITORIO_SEMENTE="11111111-1111-4111-8111-111111111111"
rodar_job() {
  (cd "$BACKEND" && env DATABASE_URL_OWNER="$URL_OWNER" PRAXIS_RH_MASTER_KEY="$(openssl rand -hex 32)" \
    PRAXIS_RH_PERMITE_SEGREDO_DE_TESTE=1 "$BACKEND/node_modules/.bin/ts-node" --transpile-only \
    src/ferramentas/cifrar-email-pessoas.ts --escritorio "$ESCRITORIO_SEMENTE" "$@") || falha "job-pessoas-cifrar-email"
}
rodar_job --dry-run
rodar_job
arrobas="$(docker exec "$CONT" psql -At -U postgres -d praxis_rh -c "SELECT count(*) FROM \"Pessoa\" WHERE \"email\" LIKE '%@%'")"
[[ "$arrobas" == 0 ]] || falha "email-com-arroba-restante:$arrobas"
echo "OK:pessoa-email-sem-arroba"

echo "PASSO 5: conferencias"
while read -r tabela antes; do
  depois="$(awk -v t="$tabela" '$1 == t {print $2}' "$TMP/depois.txt")"
  if [[ "$antes" == "$depois" ]]; then
    echo "OK:contagem:$tabela:$antes"
  else
    echo "FALHA:contagem:$tabela:antes=$antes:depois=${depois:-0}"
    exit 1
  fi
done <"$TMP/antes.txt"

resultado="$(docker exec -i "$CONT" psql -At -v ON_ERROR_STOP=1 -U postgres -d praxis_rh -f - <"$DIR/verificacoes.sql")"
echo "$resultado"
if grep -q '^FALHA:' <<<"$resultado"; then
  falha "verificacoes-pos-migracao"
fi
echo "ENSAIO OK: tag-base $TAG"
