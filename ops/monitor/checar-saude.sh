#!/usr/bin/env bash
# Monitor local do praxis.rh: HTTP da saude, disco, containers e idade do ultimo backup.
# Cada problema alerta uma vez e so repete depois de SILENCIO_S segundos (padrao 6 h).
# Sai 1 se houver problema, mesmo quando o alerta foi suprimido.
set -uo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ALERTA="$DIR/alertar.sh"
URL_SAUDE="${URL_SAUDE:-https://rh.praxishq.com.br/api/saude}"
PASTA_BACKUP="${PASTA_BACKUP:-/root/backups/praxis-rh}"
CONTAINERES="${CONTAINERES:-praxis-rh-backend-1 praxis-rh-postgres-1 praxis-rh-frontend-1}"
LIMITE_DISCO="${LIMITE_DISCO:-80}"
IDADE_MAX_BACKUP_H="${IDADE_MAX_BACKUP_H:-26}"
ESTADO_DIR="${ESTADO_DIR:-/var/lib/praxis-ops}"
SILENCIO_S="${SILENCIO_S:-21600}"
PADRAO_NOME='praxis-rh-[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]-[0-9][0-9][0-9][0-9].sql.gz'
problemas=0

registrar_problema() {
  local chave="$1" mensagem="$2" estado="$ESTADO_DIR/$1.ultimo" agora ultimo
  agora="$(date +%s)"
  problemas=$((problemas + 1))
  ultimo="$(cat "$estado" 2>/dev/null || true)"
  if [[ "$ultimo" =~ ^[0-9]+$ ]] && (( agora - ultimo < SILENCIO_S )); then
    return 0
  fi
  mkdir -p "$ESTADO_DIR" 2>/dev/null || true
  echo "$agora" > "$estado" 2>/dev/null || true
  "$ALERTA" "Monitor praxis.rh: $chave" "$mensagem" || true
}

resolver_problema() {
  rm -f -- "$ESTADO_DIR/$1.ultimo"
}

verificar_http() {
  local codigo
  codigo="$(curl --silent --output /dev/null --write-out '%{http_code}' --max-time 10 "$URL_SAUDE" 2>/dev/null || true)"
  if [[ "$codigo" == 200 ]]; then
    resolver_problema saude-http
  else
    registrar_problema saude-http "HTTP ${codigo:-000} em $URL_SAUDE"
  fi
}

verificar_disco() {
  local rotulo="$1" caminho="$2" uso
  uso="$(df -P "$caminho" 2>/dev/null | awk 'NR == 2 { sub("%", "", $5); print $5 }')"
  if [[ -z "$uso" ]]; then
    registrar_problema "disco-$rotulo" "nao foi possivel medir $caminho"
  elif (( uso > LIMITE_DISCO )); then
    registrar_problema "disco-$rotulo" "uso ${uso}% em $caminho (limite ${LIMITE_DISCO}%)"
  else
    resolver_problema "disco-$rotulo"
  fi
}

verificar_containers() {
  local nome estado
  for nome in $CONTAINERES; do
    estado="$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$nome" 2>/dev/null || echo ausente)"
    if [[ "$estado" == starting ]]; then
      continue # em partida (start_period/retries do healthcheck): nao e problema; se travar vira unhealthy
    elif [[ "$estado" == healthy || "$estado" == running ]]; then
      resolver_problema "container-$nome"
    else
      registrar_problema "container-$nome" "estado=$estado (esperado healthy; 'running' so quando o contêiner nao tem healthcheck)"
    fi
  done
}

verificar_backup() {
  local ultimo idade_s
  ultimo="$(find "$PASTA_BACKUP/diario" -maxdepth 1 -type f -name "$PADRAO_NOME" -printf '%T@\n' 2>/dev/null | sort -n | tail -n 1)"
  if [[ -z "$ultimo" ]]; then
    registrar_problema backup-ausente "nenhum diario em $PASTA_BACKUP/diario"
    return 0
  fi
  resolver_problema backup-ausente
  idade_s=$(( $(date +%s) - ${ultimo%.*} ))
  if (( idade_s > IDADE_MAX_BACKUP_H * 3600 )); then
    registrar_problema backup-antigo "ultimo diario tem $((idade_s / 3600)) h (limite ${IDADE_MAX_BACKUP_H} h)"
  else
    resolver_problema backup-antigo
  fi
}

verificar_http
verificar_disco backup "$PASTA_BACKUP"
verificar_disco raiz /
verificar_containers
verificar_backup

if (( problemas > 0 )); then
  exit 1
fi
