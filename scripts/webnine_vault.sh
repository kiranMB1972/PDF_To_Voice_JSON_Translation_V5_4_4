#!/bin/sh
# V5.3.3.1 - NEW. The WebNine Vault for Linux / macOS - the twin of scripts\WebNine_Vault.ps1 (same part ZIPs, same rules).
#   Two places that repair each other:  <main folder>/.webnine-vault   and   /usr/local/share/webnine/vault (or ~/.local/share/webnine/vault without write access)
#   check    both places complete and readable? a missing / damaged / smaller copy is restored from the other one
#   restore  OCR data -> ~/.pdfvoice/runtime/tessdata, fonts -> ~/.pdfvoice/runtime/fonts (and ~/.local/share/fonts so Edge draws every script) - never overwrites
#   auto     check + restore; online: the build bundle (make_offline_bundle.sh) is refreshed at most once a day
#   Edge's translator models and the Natural voices live inside Edge on Linux too: the voices are online-only there as well.
#   Usage: sh scripts/webnine_vault.sh check|restore|auto [root]
MODE="${1:-check}"; ROOT="${2:-$(cd "$(dirname "$0")/.." && pwd)}"; V=V5_3
HOME_DIR="${PDFVOICE_HOME:-$HOME/.pdfvoice}"; RT="$HOME_DIR/runtime"; LOG="$HOME_DIR/vault.log"; mkdir -p "$HOME_DIR"
log() { echo "$(date '+%d/%m/%Y %H:%M:%S')  [webnine-vault] $1" >> "$LOG"; echo "[webnine-vault] $1"; }
A="$ROOT/.webnine-vault"; B=/usr/local/share/webnine/vault
mkdir -p "$B" 2>/dev/null && [ -w "$B" ] || B="$HOME/.local/share/webnine/vault"
mkdir -p "$A" "$B"
count() { [ -f "$1" ] || { echo -2; return; }; unzip -tq "$1" >/dev/null 2>&1 || { echo -1; return; }; unzip -Z1 "$1" 2>/dev/null | wc -l | tr -d ' '; }
safecopy() { cp -f "$1" "$2.part" && mv -f "$2.part" "$2"; }
online() { if command -v curl >/dev/null 2>&1; then curl -fs -m 3 -o /dev/null http://www.msftconnecttest.com/connecttest.txt; else wget -q -T 3 -O /dev/null http://www.msftconnecttest.com/connecttest.txt; fi; }
check() {
  for n in $( (ls "$A"; ls "$B") 2>/dev/null | grep -E '^WebNine_Vault_.*\.(zip|json)$' | sort -u); do
    ca=$(count "$A/$n"); cb=$(count "$B/$n")
    case "$n" in *.json) [ -f "$A/$n" ] && [ ! -f "$B/$n" ] && safecopy "$A/$n" "$B/$n"; [ -f "$B/$n" ] && [ ! -f "$A/$n" ] && safecopy "$B/$n" "$A/$n"; continue;; esac
    if [ "$ca" -lt 0 ] && [ "$cb" -lt 0 ]; then log "$n is damaged in both places"; continue; fi
    if [ "$ca" -gt "$cb" ] && [ "$ca" -ge 0 ]; then safecopy "$A/$n" "$B/$n" && log "$n : shared copy restored"
    elif [ "$cb" -gt "$ca" ] && [ "$cb" -ge 0 ]; then safecopy "$B/$n" "$A/$n" && log "$n : main-folder copy restored"; fi
  done
}
part() { for d in "$A" "$B"; do f="$d/WebNine_Vault_$1_$V.zip"; [ "$(count "$f")" -gt 0 ] 2>/dev/null && { echo "$f"; return; }; done; }
restore() {
  n=0; mkdir -p "$RT/tessdata" "$RT/fonts" "$HOME/.local/share/fonts/webnine"
  for p in Lang-OCR-Indic Lang-OCR-World; do f=$(part "$p"); [ -n "$f" ] || continue
    for e in $(unzip -Z1 "$f" | grep '/tessdata_best_int/.*\.traineddata$'); do t="$RT/tessdata/$(basename "$e")"; [ -f "$t" ] || { unzip -p "$f" "$e" > "$t" && n=$((n+1)); }; done
  done
  f=$(part Lang-Fonts); if [ -n "$f" ]; then
    for e in $(unzip -Z1 "$f" | grep '\.ttf$'); do t="$RT/fonts/$(basename "$e")"; [ -f "$t" ] || { unzip -p "$f" "$e" > "$t" && cp -f "$t" "$HOME/.local/share/fonts/webnine/" && n=$((n+1)); }; done
    command -v fc-cache >/dev/null 2>&1 && fc-cache -f "$HOME/.local/share/fonts/webnine" >/dev/null 2>&1
  fi
  [ "$n" -gt 0 ] && log "$n OCR / font file(s) put back into $RT"
  return 0
}
# V5.3.3.2: newer parts from the owner's shared Google Drive folder (config/vault-drive.properties). With gdrive.apikey (config/vault-remote.properties):
#   Drive API + MD5 check; without: Google's public folder view, only missing parts. Uploads are done from the owner's Windows PC (Drive for desktop / sealed uploader).
prop() { grep -E "^[[:space:]]*$2[[:space:]]*=" "$1" 2>/dev/null | tail -1 | sed 's/^[^=]*=[[:space:]]*//;s/[[:space:]]*$//'; }
drive_pull() {
  command -v curl >/dev/null 2>&1 || return 0
  FID=$(prop "$ROOT/config/vault-drive.properties" drive.folder.id); [ -n "$FID" ] || return 0
  KEY=$(prop "$ROOT/config/vault-remote.properties" gdrive.apikey); SUB=$(prop "$ROOT/config/vault-drive.properties" drive.vault.subfolder); SUB=${SUB:-Vault}
  if [ -n "$KEY" ]; then
    list() { curl -fs -G "https://www.googleapis.com/drive/v3/files" --data-urlencode "q='$1' in parents and trashed = false" --data-urlencode "fields=files(id,name,md5Checksum,mimeType)" --data-urlencode "pageSize=1000" --data-urlencode "key=$KEY" | python3 -c 'import sys,json; [print(f["id"],f.get("md5Checksum","-"),f["mimeType"].endswith("folder") and "D" or "F",f["name"]) for f in json.load(sys.stdin)["files"]]' 2>/dev/null; }
  else
    list() { curl -fs "https://drive.google.com/embeddedfolderview?id=$1" | python3 -c '
import sys,re,html
for b in sys.stdin.read().split("class=\"flip-entry\"")[1:]:
    l=re.search(r"/(file/d|drive/folders)/([\w-]{10,})",b); t=re.search(r"flip-entry-title\"?>\s*([^<]+)<",b)
    if l and t: print(l.group(2),"-","D" if l.group(1)=="drive/folders" else "F",html.unescape(t.group(1)).strip())' 2>/dev/null; }
  fi
  VID=$(list "$FID" | awk -v s="$SUB" '$3=="D" && $4==s {print $1; exit}'); [ -n "$VID" ] || { log "Drive: no Vault folder found"; return 0; }
  list "$VID" | while read -r id md5 kind name; do
    case "$name" in WebNine_Vault_*_$V.zip) ;; *) continue;; esac
    t="$A/$name"
    if [ -f "$t" ]; then [ "$md5" = "-" ] && continue; [ "$(md5sum "$t" | cut -d' ' -f1)" = "$md5" ] && continue; fi
    if [ -n "$KEY" ]; then u="https://www.googleapis.com/drive/v3/files/$id?alt=media&key=$KEY"; else u="https://drive.usercontent.google.com/download?id=$id&export=download&confirm=t"; fi
    curl -fsL -o "$t.new" "$u" || { rm -f "$t.new"; continue; }
    [ "$md5" != "-" ] && [ "$(md5sum "$t.new" | cut -d' ' -f1)" != "$md5" ] && { rm -f "$t.new"; log "Drive: $name checksum differs"; continue; }
    if [ "$(count "$t.new")" -ge "$(count "$t")" ]; then [ -f "$t" ] && mv -f "$t" "${t%.zip}_prev.zip"; mv -f "$t.new" "$t"; log "Drive: $name taken from the owner's Drive"; else rm -f "$t.new"; fi
  done
}
auto() {
  LOCK="$HOME_DIR/vault.lock"; mkdir "$LOCK" 2>/dev/null || { log "another vault run is busy"; return; }
  trap 'rmdir "$LOCK" 2>/dev/null' EXIT
  check
  if online; then
    drive_pull
    S="$HOME_DIR/vault-full-refresh.stamp"
    if [ ! -f "$S" ] || [ $(( $(date +%s) - $(cat "$S") )) -gt 86400 ]; then
      [ -x "$ROOT/make_offline_bundle.sh" ] || [ -f "$ROOT/make_offline_bundle.sh" ] && nice -n 19 sh "$ROOT/make_offline_bundle.sh" >> "$LOG" 2>&1 && log "offline build bundle refreshed"
      date +%s > "$S"
    fi
  else log "offline: restoring what is missing from the vault"; fi
  restore
}
# V5.3.3.2 fix: the start / build do only the cheap part (check + restore); downloads and the bundle refresh run only when the machine is idle (cron, "idle")
case "$MODE" in restore) check; restore;; auto) check; restore;; idle) auto;; *) check;; esac
exit 0
