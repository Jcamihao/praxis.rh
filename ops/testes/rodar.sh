#!/usr/bin/env bash
# Provas repetiveis de ops/ (frente 2): backup, restauracao, dump truncado, retencao, flock, monitor, alerta, job.
# Uso: bash ops/testes/rodar.sh
# Variaveis: OPS_DIR (padrao: a pasta ops/ deste repositorio; os mutantes apontam para uma copia alterada),
#            PG_TESTE_CONTAINER (reaproveita um Postgres de teste ja migrado, nao o derruba).
# Cria Postgres descartavel (512 MB, 0,5 CPU, porta livre), usa pasta temporaria e remove tudo no fim.
# Sai 1 se alguma prova falhar. Nunca toca em contêiner que nao seja o proprio praxis-ops-teste-<pid>/praxis-ops-restaura-<pid>.
set -uo pipefail

AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RAIZ="$(cd "$AQUI/../.." && pwd)"
OPS="${OPS_DIR:-$RAIZ/ops}"
# shellcheck source=lib.sh
source "$AQUI/lib.sh"

T="$(mktemp -d)"
PIDS=()
PG_EXTERNO="${PG_TESTE_CONTAINER:-}"

matar_arvore() {
  pkill -P "$1" 2>/dev/null
  kill "$1" 2>/dev/null
  return 0
}

limpar() {
  local pid
  for pid in "${PIDS[@]:-}"; do
    [[ -n "$pid" ]] && matar_arvore "$pid"
  done
  [[ -n "$PG_EXTERNO" ]] || derrubar_fixture
  rm -rf "$T"
}
trap limpar EXIT

export PRAXIS_OPS_LOG="$T/ops.log" PRAXIS_OPS_ENV="$T/nao-existe.env" ESTADO_DIR="$T/estado"
unset TELEGRAM_BOT_TOKEN TELEGRAM_CHAT_ID

if [[ -n "$PG_EXTERNO" ]]; then
  PG_FIX="$PG_EXTERNO"
  PORTA_FIX="$(docker port "$PG_FIX" 5432/tcp | head -n 1 | sed 's/.*://')"
else
  echo "Subindo Postgres descartavel e aplicando as migrations..."
  subir_fixture "$RAIZ" || { echo "FALHA: fixture nao subiu"; exit 1; }
fi
echo "Fixture: $PG_FIX"

DEST="$T/destino"
backup() { PG_CONTAINER="$PG_FIX" DESTINO_LOCAL="$DEST" TRAVA="$T/backup.lock" "$@" "$OPS/backup/backup-diario.sh"; }
contar() { find "$1" -maxdepth 1 -type f -name 'praxis-rh-[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]-[0-9][0-9][0-9][0-9].sql.gz' | wc -l; }
restos_restaura() { docker ps -a --format '{{.Names}}' | grep -c '^praxis-ops-restaura-' || true; }
perm() { stat -c %a "$1"; }

echo "(a) backup"
saida="$(PG_CONTAINER="$PG_FIX" DESTINO_LOCAL="$DEST" TRAVA="$T/backup.lock" "$OPS/backup/backup-diario.sh" 2>&1)"; rc=$?
verifica "backup sai 0" igual "$rc" 0
ARQ="$(find "$DEST/diario" -type f -name 'praxis-rh-*.sql.gz' | head -n 1)"
verifica "um diario criado" igual "$(contar "$DEST/diario")" 1
verifica "arquivo com permissao 600" igual "$(perm "$ARQ")" 600
verifica "pasta diario 700" igual "$(perm "$DEST/diario")" 700
verifica "pasta semanal 700" igual "$(perm "$DEST/semanal")" 700
verifica "gzip integro" gzip -t "$ARQ"
verifica "tem COPY public" bash -c "zcat '$ARQ' | grep -q '^COPY public'"
verifica "sem .tmp sobrando" igual "$(find "$DEST" -name '.tmp-*' | wc -l)" 0
verifica "saida resume OK:backup" contem "$saida" "OK:backup:"
verifica "trava liberada apos o backup" flock -n "$T/backup.lock" true

echo "(b) restauracao em contêiner descartavel"
RES="$T/restauracoes.log"
saida="$(RESTAURACOES_LOG="$RES" "$OPS/backup/testar-restauracao.sh" "$ARQ" 2>&1)"; rc=$?
verifica "restauracao sai 0" igual "$rc" 0
N_MIGRATIONS="$(find "$RAIZ/backend/prisma/migrations" -mindepth 1 -maxdepth 1 -type d | wc -l)"
verifica "RESTAURACAO OK com 62 tabelas, $N_MIGRATIONS migrations e 59 com FORCE" contem "$saida" "RESTAURACAO OK tabelas=62 migrations=$N_MIGRATIONS escritorios=0 usuarios=0 tabelas_force_rls=59"
verifica "contêiner de restauracao removido" igual "$(restos_restaura)" 0
verifica "log da restauracao registra OK" grep -q ' OK arquivo=' "$RES"
verifica "fixture intacto apos a restauracao" docker exec "$PG_FIX" pg_isready -h 127.0.0.1 -U postgres

echo "(b2) restauracao nunca usa porta ocupada nem toca no fixture"
saida="$(PORTA="$PORTA_FIX" RESTAURACOES_LOG="$RES" "$OPS/backup/testar-restauracao.sh" "$ARQ" 2>&1)"; rc=$?
verifica "porta ocupada: sai 1 com FALHA:porta-ocupada" bash -c "[[ $rc == 1 ]] && grep -q 'FALHA:porta-ocupada' <<<'$saida'"
verifica "fixture ainda de pe" docker exec "$PG_FIX" pg_isready -h 127.0.0.1 -U postgres

echo "(b3) trap remove o contêiner ao receber TERM"
RESTAURACOES_LOG="$RES" "$OPS/backup/testar-restauracao.sh" "$ARQ" >/dev/null 2>&1 &
pid_restaura=$!
for _ in $(seq 1 30); do
  [[ "$(restos_restaura)" != 0 ]] && break
  sleep 0.5
done
verifica "contêiner existe durante a restauracao" igual "$([[ "$(restos_restaura)" != 0 ]] && echo sim)" sim
kill -TERM "$pid_restaura" 2>/dev/null
wait "$pid_restaura" 2>/dev/null
sleep 2
verifica "contêiner removido apos TERM" igual "$(restos_restaura)" 0

echo "(c) dump truncado, vazio de tabelas, sem linha final"
CORTADO="$T/cortado.sql.gz"
head -c "$(( $(stat -c %s "$ARQ") / 2 ))" "$ARQ" > "$CORTADO"
saida="$("$OPS/backup/verificar-dump.sh" "$CORTADO" 2>&1)"; rc=$?
verifica "verificar-dump: truncado sai 1 com gzip-invalido" bash -c "[[ $rc == 1 && '$saida' == 'FALHA:gzip-invalido' ]]"
saida="$(RESTAURACOES_LOG="$RES" "$OPS/backup/testar-restauracao.sh" "$CORTADO" 2>&1)"; rc=$?
verifica "restauracao do truncado sai 1 sem subir contêiner" bash -c "[[ $rc == 1 ]] && grep -q 'FALHA:dump-invalido:gzip-invalido' <<<'$saida'"
verifica "nenhum contêiner de restauracao ficou" igual "$(restos_restaura)" 0
printf -- '-- vazio\n-- PostgreSQL database dump complete\n' | gzip > "$T/sem-tabelas.sql.gz"
saida="$("$OPS/backup/verificar-dump.sh" "$T/sem-tabelas.sql.gz" 2>&1)"; rc=$?
verifica "sem COPY: sai 1 com sem-tabelas-no-dump" bash -c "[[ $rc == 1 && '$saida' == 'FALHA:sem-tabelas-no-dump' ]]"
zcat "$ARQ" | head -n -5 | gzip > "$T/sem-final.sql.gz"
saida="$("$OPS/backup/verificar-dump.sh" "$T/sem-final.sql.gz" 2>&1)"; rc=$?
verifica "gzip valido mas sem linha final: sai 1" bash -c "[[ $rc == 1 && '$saida' == 'FALHA:dump-sem-linha-final' ]]"
saida="$(RESTAURACOES_LOG="$RES" "$OPS/backup/testar-restauracao.sh" "$T/sem-final.sql.gz" 2>&1)"; rc=$?
verifica "restauracao recusa dump sem linha final" bash -c "[[ $rc == 1 ]] && grep -q 'FALHA:dump-invalido' <<<'$saida'"
{ zcat "$ARQ"; echo 'ALTER TABLE public."Usuario" NO FORCE ROW LEVEL SECURITY;'; } | gzip > "$T/rls-sem-force.sql.gz"
saida="$(RESTAURACOES_LOG="$RES" "$OPS/backup/testar-restauracao.sh" "$T/rls-sem-force.sql.gz" 2>&1)"; rc=$?
verifica "RLS sem FORCE reprova a restauracao" bash -c "[[ $rc == 1 ]] && grep -q 'FALHA:rls-sem-force:1' <<<'$saida'"

echo "(d) retencao so apaga o padrao exato, so em diario/ e semanal/"
D2="$T/ret"; mkdir -p "$D2/diario" "$D2/semanal" "$T/fora"
echo precioso > "$T/fora/alvo-do-link.txt"
for i in $(seq 1 20); do
  dia="$(printf '%02d' "$i")"
  echo x > "$D2/diario/praxis-rh-2020-01-$dia-0000.sql.gz"
done
for i in $(seq 1 10); do echo x > "$D2/semanal/praxis-rh-2019-01-$(printf '%02d' "$i")-0000.sql.gz"; done
for pasta in diario semanal; do
  echo x > "$D2/$pasta/nao-apagar.txt"
  echo x > "$D2/$pasta/praxis-rh-2018-01-01-0000.sql.gz.bak"
  echo x > "$D2/$pasta/praxis-rh-2018-01-01-00000.sql.gz"
  echo x > "$D2/$pasta/praxis-rh-2018-01-01-0000.sql.gz x"
  echo x > "$D2/$pasta/$(printf 'praxis-rh-2018-01-02-0000.sql.gz\nx')"
  ln -s "$T/fora/alvo-do-link.txt" "$D2/$pasta/praxis-rh-2017-01-01-0000.sql.gz"
  mkdir "$D2/$pasta/praxis-rh-2016-01-01-0000.sql.gz"
  echo x > "$D2/$pasta/.tmp-dump-RECENT"
done
echo x > "$T/fora/praxis-rh-2015-01-01-0000.sql.gz"
touch -d '3 days ago' "$D2/diario/.tmp-dump-abcdef"
saida="$(PG_CONTAINER="$PG_FIX" DESTINO_LOCAL="$D2" TRAVA="$T/ret.lock" OPS_DIA_DA_SEMANA=7 "$OPS/backup/backup-diario.sh" 2>&1)"; rc=$?
verifica "backup com retencao sai 0" igual "$rc" 0
verifica "14 diarios no fim" igual "$(contar "$D2/diario")" 14
verifica "8 semanais no fim (a de domingo entrou)" igual "$(contar "$D2/semanal")" 8
verifica "os mais antigos sairam" bash -c "[[ ! -e '$D2/diario/praxis-rh-2020-01-01-0000.sql.gz' && ! -e '$D2/diario/praxis-rh-2020-01-07-0000.sql.gz' && -e '$D2/diario/praxis-rh-2020-01-08-0000.sql.gz' ]]"
verifica "o mais novo (de hoje) ficou nas duas pastas" bash -c "[[ \$(ls '$D2/diario' | grep -c \"praxis-rh-\$(date -u +%F)\") == 1 && \$(ls '$D2/semanal' | grep -c \"praxis-rh-\$(date -u +%F)\") == 1 ]]"
for pasta in diario semanal; do
  verifica "$pasta: nao-apagar.txt sobrevive" test -e "$D2/$pasta/nao-apagar.txt"
  verifica "$pasta: .bak sobrevive" test -e "$D2/$pasta/praxis-rh-2018-01-01-0000.sql.gz.bak"
  verifica "$pasta: nome de 5 digitos sobrevive" test -e "$D2/$pasta/praxis-rh-2018-01-01-00000.sql.gz"
  verifica "$pasta: nome com espaco sobrevive" test -e "$D2/$pasta/praxis-rh-2018-01-01-0000.sql.gz x"
  verifica "$pasta: nome com newline sobrevive" test -e "$D2/$pasta/$(printf 'praxis-rh-2018-01-02-0000.sql.gz\nx')"
  verifica "$pasta: link simbolico sobrevive" test -L "$D2/$pasta/praxis-rh-2017-01-01-0000.sql.gz"
  verifica "$pasta: pasta com nome do padrao sobrevive" test -d "$D2/$pasta/praxis-rh-2016-01-01-0000.sql.gz"
  verifica "$pasta: temporario recente sobrevive" test -e "$D2/$pasta/.tmp-dump-RECENT"
done
verifica "alvo do link e arquivo fora das pastas intactos" bash -c "[[ -e '$T/fora/alvo-do-link.txt' && -e '$T/fora/praxis-rh-2015-01-01-0000.sql.gz' ]]"
verifica "temporario velho (3 dias) removido" test ! -e "$D2/diario/.tmp-dump-abcdef"
verifica "retencao invalida (0) e recusada sem apagar nada" bash -c "[[ \$(MANTER_DIARIOS=0 PG_CONTAINER='$PG_FIX' DESTINO_LOCAL='$D2' TRAVA='$T/ret.lock' '$OPS/backup/backup-diario.sh' >/dev/null 2>&1; echo \$?) == 1 ]] && [[ \$(ls '$D2/diario' | grep -c '^praxis-rh-') -ge 14 ]]"

echo "(e) flock impede concorrencia e libera"
D3="$T/conc"
flock "$T/conc.lock" sleep 15 &
PIDS+=("$!")
sleep 1
saida="$(PG_CONTAINER="$PG_FIX" DESTINO_LOCAL="$D3" TRAVA="$T/conc.lock" "$OPS/backup/backup-diario.sh" 2>&1)"; rc=$?
verifica "com a trava presa: sai 1 com ja-em-execucao" bash -c "[[ $rc == 1 ]] && grep -q 'ja-em-execucao' <<<'$saida'"
verifica "com a trava presa: nenhum dump criado" igual "$(find "$D3" -name 'praxis-rh-*' 2>/dev/null | wc -l)" 0
matar_arvore "${PIDS[-1]}"; sleep 1
saida="$(PG_CONTAINER="$PG_FIX" DESTINO_LOCAL="$D3" TRAVA="$T/conc.lock" "$OPS/backup/backup-diario.sh" 2>&1)"; rc=$?
verifica "trava solta: backup roda e sai 0" igual "$rc" 0

echo "(f) falhas do backup nunca deixam dump com nome final"
D4="$T/falha"
saida="$(PG_CONTAINER=nao-existe-xyz DESTINO_LOCAL="$D4" TRAVA="$T/f.lock" "$OPS/backup/backup-diario.sh" 2>&1)"; rc=$?
verifica "contêiner inexistente: sai 1" igual "$rc" 1
verifica "contêiner inexistente: sem arquivo final nem .tmp" igual "$(find "$D4" -type f | wc -l)" 0
verifica "contêiner inexistente: alerta gravado" grep -q 'Backup do praxis.rh falhou' "$PRAXIS_OPS_LOG"
mkdir -p "$T/stub-corta"
printf '#!/bin/bash\necho "-- PostgreSQL database dump"\necho "COPY public.x (a) FROM stdin;"\nexit 1\n' > "$T/stub-corta/docker"; chmod +x "$T/stub-corta/docker"
saida="$(PATH="$T/stub-corta:$PATH" DESTINO_LOCAL="$D4" TRAVA="$T/f.lock" "$OPS/backup/backup-diario.sh" 2>&1)"; rc=$?
verifica "pg_dump que morre no meio: sai 1" igual "$rc" 1
verifica "pg_dump que morre no meio: nenhum arquivo ficou" igual "$(find "$D4" -type f | wc -l)" 0
mkdir -p "$T/stub-sem-final"
printf '#!/bin/bash\necho "-- PostgreSQL database dump"\necho "COPY public.x (a) FROM stdin;"\nexit 0\n' > "$T/stub-sem-final/docker"; chmod +x "$T/stub-sem-final/docker"
saida="$(PATH="$T/stub-sem-final:$PATH" DESTINO_LOCAL="$D4" TRAVA="$T/f.lock" "$OPS/backup/backup-diario.sh" 2>&1)"; rc=$?
verifica "dump cortado que o pg_dump deu como ok: sai 1 e nao ganha nome final" bash -c "[[ $rc == 1 ]] && grep -q 'conferencia:FALHA:dump-sem-linha-final' <<<'$saida' && [[ \$(find '$D4' -type f | wc -l) == 0 ]]"
saida="$(PG_CONTAINER="$PG_FIX" DESTINO_LOCAL="$D4" TRAVA="$T/f.lock" DESTINO_REMOTO_COMANDO=/bin/false "$OPS/backup/backup-diario.sh" 2>&1)"; rc=$?
verifica "copia remota falha: sai 1 e dump local fica" bash -c "[[ $rc == 1 ]] && [[ \$(find '$D4/diario' -name 'praxis-rh-*.sql.gz' | wc -l) == 1 ]]"
verifica "copia remota falha: alerta gravado" grep -q 'Copia remota do backup falhou' "$PRAXIS_OPS_LOG"
saida="$(PG_CONTAINER="$PG_FIX" DESTINO_LOCAL="$D4" TRAVA="$T/f.lock" DESTINO_REMOTO_COMANDO='/bin/echo *' "$OPS/backup/backup-diario.sh" 2>&1)"; rc=$?
verifica "comando remoto nao expande curinga e sai 0" bash -c "[[ $rc == 0 ]] && grep -q 'OK:copia-remota' <<<'$saida'"

echo "(g) alertar.sh"
mkdir -p "$T/stub-curl"
cat > "$T/stub-curl/curl" <<'STUB'
#!/bin/bash
printf '%s\n' "$@" > "$STUB_DIR/curl.args"
cat > "$STUB_DIR/curl.stdin"
exit "${STUB_RC:-0}"
STUB
chmod +x "$T/stub-curl/curl"
export STUB_DIR="$T"
FICHA='123456:ABC-def_GHI'
printf 'TELEGRAM_BOT_TOKEN=%s\nTELEGRAM_CHAT_ID=42\n' "$FICHA" > "$T/canal.env"; chmod 600 "$T/canal.env"
PATH="$T/stub-curl:$PATH" PRAXIS_OPS_ENV="$T/canal.env" "$OPS/monitor/alertar.sh" "Assunto" "mensagem" >/dev/null 2>&1; rc=$?
verifica "alerta com canal sai 0" igual "$rc" 0
verifica "token nao aparece nos argumentos do curl (ps)" bash -c "! grep -qF '$FICHA' '$T/curl.args'"
verifica "token vai por stdin (--config -)" grep -qF "$FICHA" "$T/curl.stdin"
verifica "curl com --max-time" grep -q -- '--max-time' "$T/curl.args"
verifica "token nao aparece no log" bash -c "! grep -qF '$FICHA' '$PRAXIS_OPS_LOG'"
rm -f "$T/curl.args"
chmod 644 "$T/canal.env"
PATH="$T/stub-curl:$PATH" PRAXIS_OPS_ENV="$T/canal.env" "$OPS/monitor/alertar.sh" "A" "m" >/dev/null 2>&1; rc=$?
verifica "arquivo 644 e ignorado (sem curl) e sai 0" bash -c "[[ $rc == 0 && ! -e '$T/curl.args' ]] && grep -q 'ignorado' '$PRAXIS_OPS_LOG'"
chmod 600 "$T/canal.env"
STUB_RC=22 PATH="$T/stub-curl:$PATH" PRAXIS_OPS_ENV="$T/canal.env" "$OPS/monitor/alertar.sh" "A" "m" >/dev/null 2>&1; rc=$?
verifica "curl falhando: alertar sai 1" igual "$rc" 1
PATH="$T/stub-curl:$PATH" "$OPS/monitor/alertar.sh" "A" "sem canal" >/dev/null 2>&1; rc=$?
verifica "sem canal: so loga e sai 0" igual "$rc" 0
printf 'TELEGRAM_BOT_TOKEN=$(touch %s/pwned)\nTELEGRAM_CHAT_ID=42\n' "$T" > "$T/ruim.env"; chmod 600 "$T/ruim.env"
PATH="$T/stub-curl:$PATH" PRAXIS_OPS_ENV="$T/ruim.env" "$OPS/monitor/alertar.sh" "A" "m" >/dev/null 2>&1; rc=$?
verifica "arquivo de ambiente nunca executa comando e token invalido nao vai ao curl" bash -c "[[ ! -e '$T/pwned' && $rc == 1 ]]"
printf 'TELEGRAM_BOT_TOKEN="%s"\r\nTELEGRAM_CHAT_ID=42\r\n' "$FICHA" > "$T/aspas.env"; chmod 600 "$T/aspas.env"
PATH="$T/stub-curl:$PATH" PRAXIS_OPS_ENV="$T/aspas.env" "$OPS/monitor/alertar.sh" "A" "m" >/dev/null 2>&1; rc=$?
verifica "aspas e CRLF no arquivo de ambiente sao aceitos" igual "$rc" 0
verifica "falha do alerta nao derruba o backup (sai so com o proprio codigo 1)" bash -c "[[ \$(STUB_RC=22 PATH='$T/stub-curl:'\$PATH PRAXIS_OPS_ENV='$T/canal.env' PG_CONTAINER=nao-existe-xyz DESTINO_LOCAL='$T/f2' TRAVA='$T/f2.lock' '$OPS/backup/backup-diario.sh' >/dev/null 2>&1; echo \$?) == 1 ]]"

echo "(h) checar-saude.sh"
mkdir -p "$T/www/api" "$T/stub-docker" "$T/pb/diario"
echo ok > "$T/www/api/saude"
PORTA_WWW="$(porta_livre 15710 15750)"
python3 -m http.server "$PORTA_WWW" --bind 127.0.0.1 --directory "$T/www" >/dev/null 2>&1 &
PIDS+=("$!")
PORTA_FECHADA="$(porta_livre 15751 15790)"
cat > "$T/stub-docker/docker" <<'STUB'
#!/bin/bash
estado="$(cat "$STUB_DIR/estado-container" 2>/dev/null)"
[[ "$estado" == ausente ]] && exit 1
echo "$estado"
STUB
chmod +x "$T/stub-docker/docker"
for _ in $(seq 1 20); do curl -s -o /dev/null "http://127.0.0.1:$PORTA_WWW/api/saude" && break; sleep 0.3; done
cp "$ARQ" "$T/pb/diario/$(basename "$ARQ")"
monitor() {
  PATH="$T/stub-docker:$PATH" URL_SAUDE="http://127.0.0.1:$PORTA_WWW/api/saude" PASTA_BACKUP="$T/pb" CONTAINERES="c1 c2" \
    LIMITE_DISCO=100 "$@" "$OPS/monitor/checar-saude.sh"
}
alertas() { grep -c "$1" "$PRAXIS_OPS_LOG" || true; }
echo healthy > "$T/estado-container"
: > "$PRAXIS_OPS_LOG"; rm -rf "$ESTADO_DIR"
monitor env >/dev/null 2>&1; rc=$?
verifica "tudo saudavel: sai 0 sem alerta" bash -c "[[ $rc == 0 && ! -s '$PRAXIS_OPS_LOG' ]]"
monitor env LIMITE_DISCO=0 >/dev/null 2>&1; rc=$?
verifica "limite de disco 0: sai 1 e alerta disco" bash -c "[[ $rc == 1 ]] && grep -q 'disco-backup' '$PRAXIS_OPS_LOG'"
: > "$PRAXIS_OPS_LOG"; rm -rf "$ESTADO_DIR"
monitor env LIMITE_DISCO=100 >/dev/null 2>&1; rc=$?
verifica "limite de disco 100: sem alerta de disco" bash -c "[[ $rc == 0 ]] && ! grep -q 'disco' '$PRAXIS_OPS_LOG'"
echo starting > "$T/estado-container"; : > "$PRAXIS_OPS_LOG"; rm -rf "$ESTADO_DIR"
monitor env >/dev/null 2>&1; rc=$?
verifica "container em starting: sai 0 e nao alerta" bash -c "[[ $rc == 0 && ! -s '$PRAXIS_OPS_LOG' ]]"
echo unhealthy > "$T/estado-container"
monitor env >/dev/null 2>&1; rc=$?
verifica "container unhealthy: sai 1 e alerta" bash -c "[[ $rc == 1 ]] && grep -q 'container-c1' '$PRAXIS_OPS_LOG'"
echo ausente > "$T/estado-container"; : > "$PRAXIS_OPS_LOG"; rm -rf "$ESTADO_DIR"
monitor env >/dev/null 2>&1; rc=$?
verifica "container ausente: sai 1 e alerta" bash -c "[[ $rc == 1 ]] && grep -q 'estado=ausente' '$PRAXIS_OPS_LOG'"
echo healthy > "$T/estado-container"; : > "$PRAXIS_OPS_LOG"; rm -rf "$ESTADO_DIR"
monitor env URL_SAUDE="http://127.0.0.1:$PORTA_FECHADA/api/saude" >/dev/null 2>&1; rc=$?
verifica "saude fora do ar: 1a execucao alerta" bash -c "[[ $rc == 1 && \$(grep -c 'saude-http' '$PRAXIS_OPS_LOG') == 1 ]]"
monitor env URL_SAUDE="http://127.0.0.1:$PORTA_FECHADA/api/saude" >/dev/null 2>&1; rc=$?
verifica "anti-spam: 2a execucao nao repete, mas sai 1" bash -c "[[ $rc == 1 && \$(grep -c 'saude-http' '$PRAXIS_OPS_LOG') == 1 ]]"
echo $(( $(date +%s) - 25200 )) > "$ESTADO_DIR/saude-http.ultimo"
monitor env URL_SAUDE="http://127.0.0.1:$PORTA_FECHADA/api/saude" >/dev/null 2>&1
verifica "estado de 7 h atras: alerta de novo" igual "$(grep -c 'saude-http' "$PRAXIS_OPS_LOG")" 2
monitor env >/dev/null 2>&1
verifica "recuperou: arquivo de estado removido" test ! -e "$ESTADO_DIR/saude-http.ultimo"
mkdir -p "$T/pv/diario"; cp "$ARQ" "$T/pv/diario/$(basename "$ARQ")"; touch -d '30 hours ago' "$T/pv/diario/$(basename "$ARQ")"
: > "$PRAXIS_OPS_LOG"; rm -rf "$ESTADO_DIR"
monitor env PASTA_BACKUP="$T/pv" >/dev/null 2>&1; rc=$?
verifica "backup de 30 h: sai 1 e alerta backup-antigo" bash -c "[[ $rc == 1 ]] && grep -q 'backup-antigo' '$PRAXIS_OPS_LOG'"
: > "$PRAXIS_OPS_LOG"; rm -rf "$ESTADO_DIR"
monitor env PASTA_BACKUP="$T/nao-tem" >/dev/null 2>&1; rc=$?
verifica "sem pasta de backup: alerta backup-ausente" bash -c "[[ $rc == 1 ]] && grep -q 'backup-ausente' '$PRAXIS_OPS_LOG'"

echo "(i) cron-testes-vencidos.sh e compose do job"
mkdir -p "$T/app" "$T/stub-job"
cat > "$T/stub-job/docker" <<'STUB'
#!/bin/bash
printf '%s ' "$@" > "$STUB_DIR/job.args"
echo "vencidas=0 avisadas=0 falhas=0"
exit "${STUB_JOB_RC:-0}"
STUB
chmod +x "$T/stub-job/docker"
: > "$PRAXIS_OPS_LOG"
job() { PATH="$T/stub-job:$PATH" PRAXIS_APP_DIR="$T/app" LOG_ARQUIVO="$T/job.log" TRAVA="$T/job.lock" "$@" "$OPS/jobs/cron-testes-vencidos.sh"; }
job env >/dev/null 2>&1; rc=$?
verifica "job ok: sai 0, log com codigo=0, sem alerta" bash -c "[[ $rc == 0 && ! -s '$PRAXIS_OPS_LOG' ]] && grep -q 'codigo=0 vencidas=0' '$T/job.log'"
verifica "job usa -T, --profile jobs e o servico jobs" bash -c "grep -q -- '--profile jobs run --rm -T jobs' '$T/job.args'"
job env STUB_JOB_RC=3 >/dev/null 2>&1; rc=$?
verifica "job com codigo 3: sai 3 e alerta" bash -c "[[ $rc == 3 ]] && grep -q 'codigo de saida 3' '$PRAXIS_OPS_LOG'"
flock "$T/job.lock" sleep 6 & PIDS+=("$!"); sleep 1
job env >/dev/null 2>&1; rc=$?
verifica "job com trava presa: sai 1" igual "$rc" 1
matar_arvore "${PIDS[-1]}"
mkdir -p "$T/c"; cp "$OPS/referencia/"docker-compose.prod.vps-*.yml "$T/c/docker-compose.prod.yml"; cp "$OPS/jobs/docker-compose.jobs.yml" "$T/c/"
printf 'BACKEND_IMAGE=x\nFRONTEND_IMAGE=y\nPOSTGRES_PASSWORD=a\nPRAXIS_OWNER_PASSWORD=b\nPRAXIS_APP_PASSWORD=c\nPRAXIS_RH_MASTER_KEY=k\nPRAXIS_RH_JWT_SECRET=j\nPRAXIS_RH_ORIGENS=o\n' > "$T/c/.env.production"
compose() { (cd "$T/c" && docker compose -f docker-compose.prod.yml -f docker-compose.jobs.yml --env-file .env.production "$@"); }
verifica "jobs nao sobe no up -d normal (fora dos servicos padrao)" bash -c "cd '$T/c' && ! docker compose -f docker-compose.prod.yml -f docker-compose.jobs.yml --env-file .env.production config --services | grep -qx jobs"
verifica "jobs aparece com --profile jobs" bash -c "cd '$T/c' && docker compose -f docker-compose.prod.yml -f docker-compose.jobs.yml --env-file .env.production --profile jobs config --services | grep -qx jobs"
CFG="$(compose --profile jobs config jobs 2>&1)"
verifica "restart no e papel dono" bash -c "grep -q \"restart: 'no'\" <<<'$CFG' || grep -q 'restart: no' <<<'$CFG'"
verifica "variavel opcional ausente nao vira string vazia" nao_contem "$CFG" 'PRAXIS_RH_MENSAGERIA_DE: ""'
verifica "sem PRAXIS_OWNER_PASSWORD o compose recusa" bash -c "cd '$T/c' && sed -i '/PRAXIS_OWNER_PASSWORD/d' .env.production && ! docker compose -f docker-compose.prod.yml -f docker-compose.jobs.yml --env-file .env.production --profile jobs config jobs"
verifica "nenhum segredo literal em ops/ (token, chave, senha)" bash -c "! grep -rEn '[0-9]{8,}:[A-Za-z0-9_-]{30,}|re_[A-Za-z0-9]{20,}|PASSWORD *[=:] *[A-Za-z0-9]{6,}' '$OPS' --include='*' --exclude-dir=testes"

echo "(j) sintaxe"
for f in "$OPS"/backup/*.sh "$OPS"/monitor/*.sh "$OPS"/jobs/*.sh; do
  verifica "bash -n $(basename "$f")" bash -n "$f"
done

echo
echo "RESULTADO: passou=$PASSOU falhou=$FALHOU"
if (( FALHOU > 0 )); then
  printf 'FALHA: %s\n' "${FALHAS[@]}"
  exit 1
fi
