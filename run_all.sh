#!/bin/sh
# V5.3.3.1 - NEW. Linux / macOS twin of Run_All.bat: pre-run hooks -> build when a source is newer than the app -> start (ApplicationRun.sh) ->
#   post-run hooks (JUnit run when Java changed) -> Enter stops everything -> pre-stop / post-stop hooks.   ./run_all.sh stop  stops a running copy.
#   Voice on Linux: Microsoft Edge for Linux has the same HD Natural voices (online). Offline, Edge uses speech-dispatcher voices (install espeak-ng / festival).
cd "$(dirname "$0")" || exit 1; ROOT="$(pwd)"; PIDF="$ROOT/logs/run_all.pid"; mkdir -p logs
stop_all() {
  sh scripts/hooks.sh pre-stop "$ROOT"
  [ -f "$PIDF" ] && kill -- -"$(cat "$PIDF")" 2>/dev/null; rm -f "$PIDF"
  for port in 8089 8095 8096 8097 8098 8099 8101 8102 8103 8104; do pid=$(lsof -t -i ":$port" -sTCP:LISTEN 2>/dev/null); [ -n "$pid" ] && kill $pid 2>/dev/null; done
  sh scripts/hooks.sh post-stop "$ROOT"; echo "Stopped."
}
[ "$1" = stop ] && { stop_all; exit 0; }
sh scripts/hooks.sh pre-run "$ROOT"
JAR=$(ls target/pdf-voice-and-games-*.jar 2>/dev/null | head -1)
if [ -z "$JAR" ] || [ -n "$(find src/main camel-json-services -newer "$JAR" -type f -not -path '*/target/*' 2>/dev/null | head -1)" ]; then sh ./build_all.sh || exit 1; fi
setsid sh ./ApplicationRun.sh > logs/run_all.log 2>&1 & echo $! > "$PIDF"
echo "Waiting for the application ..."; i=0; while [ $i -lt 120 ]; do { curl -s -m 2 -o /dev/null http://127.0.0.1:8089/ || wget -q -T 2 -O /dev/null http://127.0.0.1:8089/; } 2>/dev/null && break; sleep 2; i=$((i+1)); done
sh scripts/hooks.sh post-run "$ROOT"
echo "RUNNING: http://localhost:8089 (open it in Microsoft Edge). Press Enter here to STOP everything."
read dummy
stop_all
