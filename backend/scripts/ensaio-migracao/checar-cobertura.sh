#!/usr/bin/env bash
# Confere se toda tabela alterada (ALTER/UPDATE/DELETE) por migration posterior a uma tag tem
# linha na semente do ensaio. Tabela criada pela propria migration nova fica isenta.
# Uso: checar-cobertura.sh <tag-base> [semente.sql]
set -euo pipefail

TAG="${1:?uso: checar-cobertura.sh <tag-base> [semente.sql]}"
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RAIZ="$(cd "$DIR/../../.." && pwd)"
SEMENTE="${2:-$DIR/semente.sql}"
PASTA="backend/prisma/migrations"

git -C "$RAIZ" rev-parse --verify -q "$TAG^{commit}" >/dev/null || { echo "FALHA:tag-inexistente:$TAG"; exit 1; }

novas=()
for caminho in "$RAIZ/$PASTA"/*/; do
  nome="$(basename "$caminho")"
  git -C "$RAIZ" cat-file -e "$TAG:$PASTA/$nome/migration.sql" 2>/dev/null || novas+=("$nome")
done

declare -A alvos=()
for nome in "${novas[@]}"; do
  arquivo="$RAIZ/$PASTA/$nome/migration.sql"
  mapfile -t criadas < <(grep -oP '^\s*CREATE TABLE "\K[^"]+' "$arquivo" || true)
  mapfile -t tocadas < <(grep -oP '^\s*(ALTER TABLE|UPDATE|DELETE FROM) "\K[^"]+' "$arquivo" || true)
  for tabela in "${tocadas[@]}"; do
    [[ " ${criadas[*]} " == *" $tabela "* ]] && continue
    alvos["$tabela"]=1
  done
done

if [[ ${#alvos[@]} -eq 0 ]]; then
  echo "OK:nenhuma tabela alterada depois de $TAG"
  exit 0
fi

status=0
while read -r tabela; do
  if grep -qF "INSERT INTO \"$tabela\"" "$SEMENTE"; then
    echo "OK:semente:$tabela"
  else
    echo "FALHA:semente-sem-linha:$tabela"
    status=1
  fi
done < <(printf '%s\n' "${!alvos[@]}" | sort)
exit $status
