#!/bin/sh
# V5.2.2 - NEW. Linux / Mac twin of Prewarm_Last.bat: waits for the app, then prints what DARCL's start-up pre-translation did.
# ApplicationRun.sh starts it in the background (&). Manual use while the app runs:  ./prewarm.sh
URL="${PREWARM_URL:-http://localhost:8089}"
i=0
while [ $i -lt 120 ]; do
  curl -s -o /dev/null "$URL/api/v1/prewarm/status" && break
  i=$((i + 1)); sleep 2
done
echo "DARCL pre-translate: preparing the first pages of your last book ..."
curl -s -X POST "$URL/api/v1/prewarm/run?wait=90&trigger=shell" || echo "DARCL pre-translate: the application did not answer."
echo
