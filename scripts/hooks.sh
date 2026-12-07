#!/bin/sh
# V5.3.3.1 - NEW. LIFE-CYCLE HOOKS for Linux / macOS - the twin of scripts\Hooks.ps1 (a "run-parts" with throttles). build_all.sh and run_all.sh call it:
#     pre-build  post-build  pre-run  post-run  pre-stop  post-stop  idle (cron, every 15 minutes, only when the load is low)
#   Every executable-or-not *.sh in hooks/<phase>.d/ runs in NAME order (10-..., 20-...). A file ending in .off is skipped.
#   Settings in the first 20 lines (after "#"), all optional - the same words as on Windows:
#     @mode foreground|background   @priority low|normal   @when always|online|offline   @throttle always|30m|6h|24h|7d
#     @timeout 900 (seconds, foreground)   @fail ignore|stop   @retry 0..3
#   The hook gets WEBNINE_ROOT, WEBNINE_PHASE and WEBNINE_ONLINE (1/0). Log: ~/.pdfvoice/hooks.log   State: ~/.pdfvoice/hooks-state/
#   Usage: sh scripts/hooks.sh <phase> [root]      sh scripts/hooks.sh --install-cron [root]      sh scripts/hooks.sh --list [root]
PHASE="$1"; ROOT="${2:-$(cd "$(dirname "$0")/.." && pwd)}"
HOME_DIR="${PDFVOICE_HOME:-$HOME/.pdfvoice}"; STATE="$HOME_DIR/hooks-state"; LOG="$HOME_DIR/hooks.log"; mkdir -p "$STATE"
log() { echo "$(date '+%d/%m/%Y %H:%M:%S')  [hooks:$PHASE] $1" >> "$LOG"; echo "[hooks:$PHASE] $1"; }
online() { if command -v curl >/dev/null 2>&1; then curl -fs -m 3 -o /dev/null http://www.msftconnecttest.com/connecttest.txt; else wget -q -T 3 -O /dev/null http://www.msftconnecttest.com/connecttest.txt; fi; }
seconds() { case "$1" in always|'') echo 0;; *m) echo $(( ${1%m} * 60 ));; *h) echo $(( ${1%h} * 3600 ));; *d) echo $(( ${1%d} * 86400 ));; *) echo 0;; esac; }
setting() { v=$(head -20 "$1" | grep -o "@$2[[:space:]]\+[^[:space:]]*" | head -1 | awk '{print tolower($2)}'); echo "${v:-$3}"; }

if [ "$PHASE" = "--list" ]; then for d in "$ROOT"/hooks/*.d; do echo "$(basename "$d")"; ls "$d" 2>/dev/null | sed 's/^/   /'; done; exit 0; fi
if [ "$PHASE" = "--install-cron" ]; then
  command -v crontab >/dev/null 2>&1 || exit 0
  LINE="*/15 * * * * [ \$(cut -d' ' -f1 /proc/loadavg 2>/dev/null | cut -d. -f1) -lt 1 ] && nice -n 19 sh \"$ROOT/scripts/hooks.sh\" idle \"$ROOT\" >/dev/null 2>&1   # webnine-idle-hooks"
  ( crontab -l 2>/dev/null | grep -v 'webnine-idle-hooks'; echo "$LINE" ) | crontab - && PHASE=install && log "idle hooks registered in cron (every 15 min, only when the load is low)"
  exit 0
fi
DIR="$ROOT/hooks/$PHASE.d"; [ -n "$PHASE" ] && [ -d "$DIR" ] || exit 0
export WEBNINE_ROOT="$ROOT" WEBNINE_PHASE="$PHASE"
ON=""; RC=0
for H in "$DIR"/*.sh; do
  [ -f "$H" ] || continue
  N=$(basename "$H"); KEY="$STATE/$PHASE--$N"
  MODE=$(setting "$H" mode foreground); PRI=$(setting "$H" priority low); WHEN=$(setting "$H" when always)
  THR=$(seconds "$(setting "$H" throttle always)"); TMO=$(setting "$H" timeout 900); FAIL=$(setting "$H" fail ignore); RETRY=$(setting "$H" retry 0)
  if [ "$WHEN" != always ]; then
    [ -z "$ON" ] && { if online; then ON=1; else ON=0; fi; }
    { [ "$WHEN" = online ] && [ "$ON" = 0 ]; } && continue
    { [ "$WHEN" = offline ] && [ "$ON" = 1 ]; } && continue
  fi
  export WEBNINE_ONLINE="${ON:-1}"
  if [ "$THR" -gt 0 ] && [ -f "$KEY" ]; then LAST=$(cat "$KEY" 2>/dev/null || echo 0); [ $(( $(date +%s) - LAST )) -lt "$THR" ] && continue; fi
  NICE=""; [ "$PRI" = low ] && NICE="nice -n 10"
  if [ "$MODE" = background ]; then
    nohup $NICE sh "$H" >> "$LOG" 2>&1 &
    date +%s > "$KEY"; log "$N started in the background"; continue
  fi
  OK=1; T=0
  while [ "$T" -le "$RETRY" ]; do
    START=$(date +%s)
    if command -v timeout >/dev/null 2>&1; then $NICE timeout "$TMO" sh "$H"; else $NICE sh "$H"; fi
    CODE=$?
    if [ "$CODE" = 0 ]; then OK=0; log "$N done in $(( $(date +%s) - START )) s"; break; fi
    [ "$CODE" = 124 ] && log "$N stopped after $TMO s (timeout)" || log "$N FAILED (exit $CODE)"
    T=$((T + 1))
  done
  date +%s > "$KEY"
  if [ "$OK" != 0 ] && [ "$FAIL" = stop ]; then RC=1; log "the phase stops here (@fail stop)"; break; fi
done
exit $RC
