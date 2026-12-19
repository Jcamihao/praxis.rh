#!/usr/bin/env bash
# Funcoes comuns das provas de ops/ (fixture de Postgres descartavel e asserts). Uso: source lib.sh
# O fixture nunca e o banco de producao: contêiner proprio (praxis-ops-teste-<pid>), porta livre conferida,
# --memory 512m --cpus 0.5, removido no fim. Senhas dos papeis de teste vem de docker/initdb/01-roles.sql (nao impressas).

PASSOU=0
FALHOU=0
FALHAS=()

porta_ocupada() { ss -ltn | awk '{print $4}' | grep -qE "[:.]$1$"; }

porta_livre() {
  local p
  for p in $(seq "$1" "$2"); do
    porta_ocupada "$p" || { echo "$p"; return 0; }
  done
  return 1
}

# verifica "descricao" <comando...>: passa se o comando sair 0
verifica() {
  local descricao="$1"
  shift
  if "$@" >/dev/null 2>&1; then
    PASSOU=$((PASSOU + 1))
    echo "  ok    $descricao"
  else
    FALHOU=$((FALHOU + 1))
    FALHAS+=("$descricao")
    echo "  FALHA $descricao"
  fi
}

contem() { grep -qF -- "$2" <<<"$1"; }
nao_contem() { ! grep -qF -- "$2" <<<"$1"; }
igual() { [[ "$1" == "$2" ]]; }

subir_fixture() {
  local raiz="$1" senha_owner nome d i
  senha_owner="$(grep -o "PASSWORD '[^']*'" "$raiz/docker/initdb/01-roles.sql" | sed -n 1p | sed "s/^PASSWORD '//; s/'\$//")"
  PG_FIX="praxis-ops-teste-$$"
  PORTA_FIX="$(porta_livre 15650 15700)" || return 1
  docker run -d --rm --name "$PG_FIX" --memory 512m --cpus 0.5 -p "127.0.0.1:$PORTA_FIX:5432" \
    -e POSTGRES_PASSWORD=x -v "$raiz/docker/initdb:/docker-entrypoint-initdb.d:ro" postgres:16-alpine >/dev/null || return 1
  for i in $(seq 1 90); do
    docker exec "$PG_FIX" psql -h 127.0.0.1 -U postgres -d praxis_rh -tAc 'SELECT 1' >/dev/null 2>&1 && break
    sleep 1
  done
  {
    echo 'CREATE TABLE "_prisma_migrations" (id text PRIMARY KEY, checksum text NOT NULL, finished_at timestamptz, migration_name varchar(255) NOT NULL, logs text, rolled_back_at timestamptz, started_at timestamptz NOT NULL DEFAULT now(), applied_steps_count integer NOT NULL DEFAULT 0);'
    for d in "$raiz"/backend/prisma/migrations/*/; do
      cat "$d/migration.sql"
      nome="$(basename "$d")"
      echo "INSERT INTO \"_prisma_migrations\"(id, checksum, migration_name, finished_at, applied_steps_count) VALUES ('$nome', 'x', '$nome', now(), 1);"
    done
    # Migration revertida com 'migrate resolve --rolled-back' (caso real da v0.6.0): nao conta como pendente.
    echo "INSERT INTO \"_prisma_migrations\"(id, checksum, migration_name, rolled_back_at, applied_steps_count) VALUES ('revertida-teste', 'x', 'revertida_teste', now(), 0);"
  } | docker exec -i -e PGPASSWORD="$senha_owner" "$PG_FIX" psql -q -h 127.0.0.1 -U praxis_rh_owner -d praxis_rh -v ON_ERROR_STOP=1 >/dev/null
}

derrubar_fixture() {
  if [[ "${PG_FIX:-}" =~ ^praxis-ops-teste-[0-9]+$ ]]; then
    docker rm -f "$PG_FIX" >/dev/null 2>&1 || true
  fi
}
