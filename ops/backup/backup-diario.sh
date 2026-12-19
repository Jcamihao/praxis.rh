#!/usr/bin/env bash
# Backup diario do banco do praxis.rh: pg_dump | gzip, conferido antes de ganhar o nome final.
# Retencao: 14 diarios e 8 semanais (copia do domingo). So remove arquivos com o padrao do nome.
# Saida: so contagens e caminhos. Codigo 1 em falha.
set -Eeuo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ALERTA="$DIR/../monitor/alertar.sh"
PG_CONTAINER="${PG_CONTAINER:-praxis-rh-postgres-1}"
PG_USUARIO="${PG_USUARIO:-postgres}"
PG_BANCO="${PG_BANCO:-praxis_rh}"
DESTINO_LOCAL="${DESTINO_LOCAL:-/root/backups/praxis-rh}"
DESTINO_REMOTO_COMANDO="${DESTINO_REMOTO_COMANDO:-}"
TRAVA="${TRAVA:-/var/lock/praxis-rh-backup.lock}"
MANTER_DIARIOS="${MANTER_DIARIOS:-14}"
MANTER_SEMANAIS="${MANTER_SEMANAIS:-8}"
DIA_DA_SEMANA="${OPS_DIA_DA_SEMANA:-$(date -u +%u)}"
PADRAO_NOME='praxis-rh-[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]-[0-9][0-9][0-9][0-9].sql.gz'
TMP=""

falhar() {
  echo "FALHA:backup:$1" >&2
  "$ALERTA" "Backup do praxis.rh falhou" "$1" || true
  exit 1
}

limpar() {
  if [[ -n "$TMP" ]]; then
    rm -f -- "$TMP"
  fi
}

# Sobras de um dump interrompido por kill -9 (o trap nao roda): so o prefixo exato, com mais de 1 dia.
remover_temporarios_velhos() {
  find "$1" -maxdepth 1 -type f -name '.tmp-dump-??????' -mmin +1440 -delete
}

aplicar_retencao() {
  local pasta="$1" manter="$2" nome
  local -a arquivos
  mapfile -t arquivos < <(find "$pasta" -maxdepth 1 -type f -name "$PADRAO_NOME" -printf '%f\n' | sort -r)
  for nome in "${arquivos[@]:$manter}"; do
    rm -f -- "$pasta/$nome"
  done
}

[[ "$MANTER_DIARIOS" =~ ^[1-9][0-9]*$ && "$MANTER_SEMANAIS" =~ ^[1-9][0-9]*$ ]] || {
  echo "FALHA:backup:MANTER_DIARIOS e MANTER_SEMANAIS precisam ser inteiros >= 1" >&2
  exit 1
}

trap 'falhar "erro inesperado na linha $LINENO"' ERR
trap limpar EXIT

umask 077
exec 9>"$TRAVA" || falhar "trava-indisponivel"
flock -n 9 || falhar "ja-em-execucao"

pasta_diario="$DESTINO_LOCAL/diario"
pasta_semanal="$DESTINO_LOCAL/semanal"
nome="praxis-rh-$(date -u +%Y-%m-%d-%H%M).sql.gz"
final="$pasta_diario/$nome"
mkdir -p "$pasta_diario" "$pasta_semanal"
TMP="$(mktemp "$pasta_diario/.tmp-dump-XXXXXX")"

docker exec "$PG_CONTAINER" pg_dump -U "$PG_USUARIO" -d "$PG_BANCO" | gzip -c > "$TMP" ||
  falhar "pg_dump-ou-contener:$PG_CONTAINER"
chmod 600 "$TMP"

conferencia="$("$DIR/verificar-dump.sh" "$TMP")" || falhar "conferencia:$conferencia"

mv -f -- "$TMP" "$final"
TMP=""
echo "OK:backup:$final:$conferencia:bytes=$(stat -c %s "$final")"

if [[ "$DIA_DA_SEMANA" == 7 ]]; then
  copia_semanal="$(mktemp "$pasta_semanal/.tmp-dump-XXXXXX")"
  cp -- "$final" "$copia_semanal"
  mv -f -- "$copia_semanal" "$pasta_semanal/$nome"
  echo "OK:semanal:$pasta_semanal/$nome"
fi

status=0
if [[ -n "$DESTINO_REMOTO_COMANDO" ]]; then
  read -r -a comando_remoto <<<"$DESTINO_REMOTO_COMANDO" # separa por espaco sem expandir curingas
  if "${comando_remoto[@]}" "$final" >/dev/null 2>&1; then
    echo "OK:copia-remota:$nome"
  else
    status=1
    echo "FALHA:copia-remota:$nome (dump local mantido)" >&2
    "$ALERTA" "Copia remota do backup falhou" "arquivo=$nome; o dump local foi mantido" || true
  fi
fi

aplicar_retencao "$pasta_diario" "$MANTER_DIARIOS"
aplicar_retencao "$pasta_semanal" "$MANTER_SEMANAIS"
remover_temporarios_velhos "$pasta_diario"
remover_temporarios_velhos "$pasta_semanal"
echo "OK:retencao:diarios=$(find "$pasta_diario" -maxdepth 1 -type f -name "$PADRAO_NOME" | wc -l):semanais=$(find "$pasta_semanal" -maxdepth 1 -type f -name "$PADRAO_NOME" | wc -l)"
exit "$status"
