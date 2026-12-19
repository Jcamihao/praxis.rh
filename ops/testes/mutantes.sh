#!/usr/bin/env bash
# Mutantes de ops/: injeta um defeito por vez numa copia dos scripts e confirma que bash ops/testes/rodar.sh falha.
# Uso: bash ops/testes/mutantes.sh   (um Postgres descartavel e reaproveitado entre os mutantes; tudo removido no fim)
# Saida: uma linha por mutante (MORTO = as provas pegaram; SOBREVIVENTE = nenhuma prova falhou).
set -uo pipefail

AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RAIZ="$(cd "$AQUI/../.." && pwd)"
# shellcheck source=lib.sh
source "$AQUI/lib.sh"

M="$(mktemp -d)"
limpar() { derrubar_fixture; rm -rf "$M"; }
trap limpar EXIT

subir_fixture "$RAIZ" || { echo "FALHA: fixture nao subiu"; exit 1; }
export PG_TESTE_CONTAINER="$PG_FIX"

# So os contêineres de restauracao de teste (nome exato praxis-ops-restaura-<pid>); um mutante sem trap os deixa para tras.
remover_restos() {
  docker ps -a --format '{{.Names}}' | grep -E '^praxis-ops-restaura-[0-9]+$' | xargs -r docker rm -f >/dev/null 2>&1
  return 0
}

echo "Linha de base (sem defeito): precisa passar"
if ! bash "$RAIZ/ops/testes/rodar.sh" >"$M/base.log" 2>&1; then
  echo "FALHA: a linha de base falhou; mutantes nao valem"
  grep '^  FALHA' "$M/base.log"
  exit 1
fi
remover_restos

# nome | arquivo (dentro de ops/) | expressao sed
MUTANTES=(
  "sem-gzip-t|backup/verificar-dump.sh|s/gzip -t \"\$arquivo\"/true/"
  "sem-checagem-copy|backup/verificar-dump.sh|s/(( tabelas == 0 ))/(( tabelas < 0 ))/"
  "sem-linha-final|backup/verificar-dump.sh|s/^if ! zcat .* | tail -n 10 .*; then$/if false; then/"
  "retencao-padrao-asterisco|backup/backup-diario.sh|s/^PADRAO_NOME=.*/PADRAO_NOME='*'/"
  "retencao-sem-type-f|backup/backup-diario.sh|s/-maxdepth 1 -type f -name \"\$PADRAO_NOME\" -printf/-maxdepth 1 -name \"\$PADRAO_NOME\" -printf/"
  "restore-sem-trap|backup/testar-restauracao.sh|s/^trap limpar EXIT\$/:/"
  "backup-sem-flock|backup/backup-diario.sh|s/^flock -n 9 .*\$/:/"
  "disco-invertido|monitor/checar-saude.sh|s/(( uso > LIMITE_DISCO ))/(( uso < LIMITE_DISCO ))/"
  "sem-teste-de-idade|monitor/checar-saude.sh|s/(( idade_s > IDADE_MAX_BACKUP_H \* 3600 ))/(( 0 ))/"
  "container-starting-alerta|monitor/checar-saude.sh|s/\[\[ \"\$estado\" == starting \]\]/[[ \"\$estado\" == __nunca__ ]]/"
  "sem-antispam|monitor/checar-saude.sh|s/(( agora - ultimo < SILENCIO_S ))/(( 0 ))/"
  "conferencia-ignorada|backup/backup-diario.sh|s/ || falhar \"conferencia:\$conferencia\"/ || true/"
  "sem-umask|backup/backup-diario.sh|s/^umask 077\$/:/"
  "token-na-linha-de-comando|monitor/alertar.sh|s|--config -|\"https://api.telegram.org/bot\$TELEGRAM_BOT_TOKEN/sendMessage\"|"
  "alertar-sem-checagem-600|monitor/alertar.sh|s/!= 600 \]\]/!= 0 ]]/"
  "job-sem-profile|jobs/docker-compose.jobs.yml|s/profiles: \['jobs'\]/profiles: []/"
  "sem-trap-limpeza-backup|backup/backup-diario.sh|s/^trap limpar EXIT\$/:/"
)

FILTRO=" $* "
MORTOS=0
SOBREVIVENTES=()
for item in "${MUTANTES[@]}"; do
  IFS='|' read -r nome arquivo expressao <<<"$item"
  [[ "$FILTRO" == "  " || "$FILTRO" == *" $nome "* ]] || continue
  rm -rf "$M/r"; mkdir -p "$M/r"
  cp -r "$RAIZ/ops" "$M/r/ops"
  ln -s "$RAIZ/docker" "$M/r/docker"
  ln -s "$RAIZ/backend" "$M/r/backend"
  sed -i -e "$expressao" "$M/r/ops/$arquivo"
  if cmp -s "$RAIZ/ops/$arquivo" "$M/r/ops/$arquivo"; then
    echo "INVALIDO  $nome (a expressao nao alterou $arquivo)"
    SOBREVIVENTES+=("$nome(invalido)")
    continue
  fi
  saida="$(bash "$M/r/ops/testes/rodar.sh" 2>&1)"; rc=$?
  if (( rc != 0 )); then
    MORTOS=$((MORTOS + 1))
    echo "MORTO     $nome -> $(grep -c '^  FALHA' <<<"$saida") prova(s) falharam; ex.: $(grep -m1 '^  FALHA' <<<"$saida" | sed 's/^  FALHA //')"
  else
    SOBREVIVENTES+=("$nome")
    echo "SOBREVIVE $nome"
  fi
  remover_restos
  sleep 3
done
echo
echo "MUTANTES: mortos=$MORTOS sobreviventes=${#SOBREVIVENTES[@]}"
(( ${#SOBREVIVENTES[@]} == 0 ))
