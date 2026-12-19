#!/usr/bin/env bash
# Teste de restauracao: sobe um Postgres descartavel, restaura o dump e confere contagens e RLS.
# Uso: testar-restauracao.sh <arquivo.sql.gz>. Imprime RESTAURACAO OK ou FALHA:<motivo>. Codigo 1 em falha.
# Registra cada execucao em <pasta do dump>/../restauracoes.log (ou RESTAURACOES_LOG).
set -uo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RAIZ="$(cd "$DIR/../.." && pwd)"
INITDB="$RAIZ/docker/initdb"
ALERTA="$DIR/../monitor/alertar.sh"
IMAGEM="${IMAGEM_POSTGRES:-postgres:16-alpine}"
ARQUIVO="${1:?uso: testar-restauracao.sh <arquivo.sql.gz>}"
CONT="praxis-ops-restaura-$$"
TMP="$(mktemp -d)"
PORTA="${PORTA:-}"
LOG=""

registrar() {
  mkdir -p "$(dirname "$LOG")" 2>/dev/null || true
  printf '%s %s\n' "$(date -u +%FT%TZ)" "$1" >> "$LOG" 2>/dev/null || true
}

falhar() {
  echo "FALHA:$1"
  registrar "FALHA arquivo=$(basename "$ARQUIVO") motivo=$1"
  "$ALERTA" "Teste de restauracao falhou" "$1 ($(basename "$ARQUIVO"))" || true
  exit 1
}

porta_ocupada() {
  ss -ltn | awk '{print $4}' | grep -qE "[:.]$1$"
}

escolher_porta() {
  local candidata
  for candidata in $(seq 15450 15600); do
    if ! porta_ocupada "$candidata"; then
      echo "$candidata"
      return 0
    fi
  done
  return 1
}

consultar() {
  docker exec -i "$CONT" psql -h 127.0.0.1 -U postgres -d praxis_rh -At -F '|' -v ON_ERROR_STOP=1 -c "$1"
}

limpar() {
  # So remove o contêiner descartavel deste teste; o nome nunca e o do banco de producao.
  if [[ "$CONT" =~ ^praxis-ops-restaura-[0-9]+$ ]]; then
    docker rm -f "$CONT" >/dev/null 2>&1 || true
  fi
  rm -rf "$TMP"
  if [[ -n "$PORTA" ]] && porta_ocupada "$PORTA"; then
    echo "FALHA:porta-ainda-ocupada:$PORTA" >&2
  fi
}
trap limpar EXIT

[[ -f "$ARQUIVO" ]] || falhar "arquivo-ausente"
LOG="${RESTAURACOES_LOG:-$(cd "$(dirname "$ARQUIVO")/.." && pwd)/restauracoes.log}"

conferencia="$("$DIR/verificar-dump.sh" "$ARQUIVO")" || falhar "dump-invalido:${conferencia#FALHA:}"

[[ -n "$PORTA" ]] || PORTA="$(escolher_porta)" || falhar "sem-porta-livre"
porta_ocupada "$PORTA" && falhar "porta-ocupada:$PORTA"

docker run -d --rm --name "$CONT" --memory 512m --cpus 0.5 -p "127.0.0.1:$PORTA:5432" \
  -e POSTGRES_PASSWORD=x -v "$INITDB:/docker-entrypoint-initdb.d:ro" "$IMAGEM" >/dev/null 2>&1 ||
  falhar "subir-postgres"

pronto=""
for _ in $(seq 1 90); do
  if docker exec "$CONT" pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1 &&
     docker exec "$CONT" psql -h 127.0.0.1 -U postgres -d praxis_rh -tAc 'SELECT 1' >/dev/null 2>&1; then
    pronto=1
    break
  fi
  sleep 1
done
[[ -n "$pronto" ]] || falhar "banco-nao-subiu"

gzip -dc "$ARQUIVO" |
  docker exec -i "$CONT" psql -q -h 127.0.0.1 -U postgres -d praxis_rh -v ON_ERROR_STOP=1 >"$TMP/restauracao.log" 2>&1 ||
  falhar "restauracao-do-dump"

tabelas="$(consultar "SELECT count(*) FROM pg_tables WHERE schemaname = 'public'")" || falhar "consulta:tabelas"
migracoes="$(consultar "SELECT count(*) FILTER (WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL), count(*) FILTER (WHERE finished_at IS NULL OR rolled_back_at IS NOT NULL) FROM \"_prisma_migrations\"")" || falhar "consulta:migrations"
linhas="$(consultar "SELECT (SELECT count(*) FROM \"Escritorio\"), (SELECT count(*) FROM \"Usuario\")")" || falhar "consulta:contagens"
rls="$(consultar "SELECT count(*) FILTER (WHERE c.relrowsecurity AND NOT c.relforcerowsecurity), count(*) FILTER (WHERE c.relforcerowsecurity) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind = 'r'")" || falhar "consulta:rls"

IFS='|' read -r migr_ok migr_pendentes <<<"$migracoes"
IFS='|' read -r escritorios usuarios <<<"$linhas"
IFS='|' read -r rls_sem_force rls_com_force <<<"$rls"

(( migr_ok > 0 )) || falhar "sem-migrations-finalizadas"
(( migr_pendentes == 0 )) || falhar "migrations-pendentes:$migr_pendentes"
(( rls_sem_force == 0 )) || falhar "rls-sem-force:$rls_sem_force"
(( rls_com_force > 0 )) || falhar "nenhuma-tabela-com-force-rls"

resultado="RESTAURACAO OK tabelas=$tabelas migrations=$migr_ok escritorios=$escritorios usuarios=$usuarios tabelas_force_rls=$rls_com_force"
echo "$resultado"
registrar "OK arquivo=$(basename "$ARQUIVO") tabelas=$tabelas migrations=$migr_ok escritorios=$escritorios usuarios=$usuarios tabelas_force_rls=$rls_com_force"
