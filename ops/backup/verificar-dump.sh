#!/usr/bin/env bash
# Confere um dump do pg_dump: gzip integro, ao menos uma tabela (linha COPY public) e a linha final
# "PostgreSQL database dump complete" (ausente = dump cortado antes do fim).
# Saida: OK:dump-integro:tabelas=N, ou FALHA:<motivo> com codigo 1.
set -euo pipefail

arquivo="${1:?uso: verificar-dump.sh <arquivo.sql.gz>}"

if ! gzip -t "$arquivo" 2>/dev/null; then
  echo "FALHA:gzip-invalido"
  exit 1
fi

tabelas="$(zcat "$arquivo" | grep -c '^COPY public' || true)"
if (( tabelas == 0 )); then
  echo "FALHA:sem-tabelas-no-dump"
  exit 1
fi

if ! zcat "$arquivo" | tail -n 10 | grep -q -- '^-- PostgreSQL database dump complete'; then
  echo "FALHA:dump-sem-linha-final"
  exit 1
fi

echo "OK:dump-integro:tabelas=$tabelas"
