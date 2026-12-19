#!/usr/bin/env bash
# Cron diario do teste de 14 dias (12:00 UTC = 09:00 em Sao Paulo). Roda o job no compose de producao.
# Usa flock, grava log com data e alerta se o codigo de saida for diferente de 0.
# Caminhos sobrescrevivel por PRAXIS_APP_DIR, LOG_ARQUIVO e TRAVA (testes).
set -uo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ALERTA="$DIR/../monitor/alertar.sh"
APP_DIR="${PRAXIS_APP_DIR:-/root/infra-vps/apps/praxis-rh}"
LOG="${LOG_ARQUIVO:-/var/log/praxis-rh-testes-vencidos.log}"
TRAVA="${TRAVA:-/var/lock/praxis-rh-testes-vencidos.lock}"

registrar() {
  mkdir -p "$(dirname "$LOG")" 2>/dev/null || true
  printf '%s %s\n' "$(date -u +%FT%TZ)" "$1" >> "$LOG"
}

alertar() {
  "$ALERTA" "Testes vencidos: $1" "$2" || true
}

exec 9>"$TRAVA" || { registrar "FALHA trava-indisponivel"; exit 1; }
if ! flock -n 9; then
  registrar "FALHA ja-em-execucao"
  alertar "ja em execucao" "o job anterior ainda nao terminou"
  exit 1
fi

if ! cd "$APP_DIR"; then
  registrar "FALHA pasta-ausente:$APP_DIR"
  alertar "pasta ausente" "$APP_DIR"
  exit 1
fi

saida="$(docker compose -f docker-compose.prod.yml -f docker-compose.jobs.yml --env-file .env.production \
  --profile jobs run --rm -T jobs npm run --silent escritorio:testes-vencidos 2>&1)"
codigo=$?

registrar "codigo=$codigo $(tail -n 1 <<<"$saida")"
if (( codigo != 0 )); then
  alertar "codigo de saida $codigo" "veja $LOG"
fi
exit "$codigo"
