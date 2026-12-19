#!/usr/bin/env bash
# Alerta do praxis.rh. Sempre grava em log. Envia por Telegram quando TELEGRAM_BOT_TOKEN e
# TELEGRAM_CHAT_ID existem no ambiente ou no arquivo de ambiente (PRAXIS_OPS_ENV, padrao
# /etc/praxis-ops.env, que precisa estar com permissao 600). Sem canal: so loga e sai 0.
# Uso: alertar.sh <assunto> <mensagem>. Nunca imprime segredo.
set -uo pipefail

assunto="${1:-alerta}"
mensagem="${2:-}"
LOG="${PRAXIS_OPS_LOG:-/var/log/praxis-ops.log}"
AMBIENTE="${PRAXIS_OPS_ENV:-/etc/praxis-ops.env}"
texto="[$(date -u +%FT%TZ)] $assunto: $mensagem"

registrar() {
  mkdir -p "$(dirname "$LOG")" 2>/dev/null || true
  printf '%s\n' "$1" >> "$LOG" 2>/dev/null || printf '%s\n' "$1" >&2
}

carregar_ambiente() {
  [[ -f "$AMBIENTE" ]] || return 0
  if [[ "$(stat -c %a "$AMBIENTE")" != 600 ]]; then
    registrar "[$(date -u +%FT%TZ)] AVISO: $AMBIENTE ignorado (permissao diferente de 600)"
    return 0
  fi
  if [[ "$(stat -c %u "$AMBIENTE")" != "$(id -u)" && "$(stat -c %u "$AMBIENTE")" != 0 ]]; then
    registrar "[$(date -u +%FT%TZ)] AVISO: $AMBIENTE ignorado (dono diferente do usuario atual e de root)"
    return 0
  fi
  # Le so as duas chaves, sem executar nada do arquivo (nada de source). Aceita aspas ao redor e CRLF.
  local linha chave valor
  while IFS= read -r linha || [[ -n "$linha" ]]; do
    linha="${linha%$'\r'}"
    if [[ "$linha" =~ ^(TELEGRAM_BOT_TOKEN|TELEGRAM_CHAT_ID)=(.*)$ ]]; then
      chave="${BASH_REMATCH[1]}"
      valor="${BASH_REMATCH[2]}"
      valor="${valor#[\"\']}"
      valor="${valor%[\"\']}"
      [[ -n "${!chave:-}" ]] || export "$chave=$valor"
    fi
  done < "$AMBIENTE"
}

enviar_telegram() {
  printf 'url = "https://api.telegram.org/bot%s/sendMessage"\n' "$TELEGRAM_BOT_TOKEN" |
    curl --silent --show-error --fail --max-time 10 --output /dev/null --config - \
      --data-urlencode "chat_id=$TELEGRAM_CHAT_ID" --data-urlencode "text=$texto"
}

registrar "$texto"
carregar_ambiente

if [[ -n "${TELEGRAM_BOT_TOKEN:-}" && -n "${TELEGRAM_CHAT_ID:-}" ]]; then
  # O token entra numa linha de configuracao do curl: so caracteres de token valido (evita injetar opcoes).
  if [[ ! "$TELEGRAM_BOT_TOKEN" =~ ^[0-9]+:[A-Za-z0-9_-]+$ ]]; then
    registrar "[$(date -u +%FT%TZ)] FALHA: TELEGRAM_BOT_TOKEN com formato invalido (nao enviado)"
    exit 1
  fi
  if ! enviar_telegram 2>/dev/null; then
    registrar "[$(date -u +%FT%TZ)] FALHA: envio pelo Telegram nao confirmado"
    exit 1
  fi
fi
exit 0
