#!/bin/sh
# V4.4.4.4.2 - Linux / macOS: makes sure Java 21 (and, if asked, Node.js + Maven) are present. Installs into ~/.pdfvoice/runtime (no root needed).
# Writes runtime/env.sh for run.sh. Exit 0 = Java ready.  Usage: sh prepare_prerequisites.sh [app-folder]
ROOT="${1:-$(cd "$(dirname "$0")" && pwd)}"
RT="${PDFVOICE_HOME:-$HOME/.pdfvoice}/runtime"; mkdir -p "$RT"; LOG="$RT/../prereq.log"
log() { echo "$1"; echo "$(date '+%Y-%m-%dT%H:%M:%S') $1" >> "$LOG"; }
cfg() { v=$(grep -E "^[[:space:]]*$1[[:space:]]*=" "$ROOT/config/prerequisites.properties" 2>/dev/null | tail -1 | sed 's/^[^=]*=[[:space:]]*//;s/[[:space:]]*$//'); echo "${v:-$2}"; }
NEED=$(cfg java.required 21); BT=$(cfg install.build-tools false); NV=$(cfg node.version 20.18.0); MV=$(cfg maven.version 3.9.9)
case "$(uname -s)" in Linux) OS=linux; NOS=linux;; Darwin) OS=mac; NOS=darwin;; *) log "Unsupported system $(uname -s). On Windows use Application_run.bat."; exit 2;; esac
case "$(uname -m)" in x86_64|amd64) AR=x64; NAR=x64;; aarch64|arm64) AR=aarch64; NAR=arm64;; *) log "Unsupported CPU $(uname -m)"; exit 2;; esac
get() { if command -v curl >/dev/null 2>&1; then curl -fsSL --retry 2 -o "$2" "$1"; else wget -q -O "$2" "$1"; fi; }
gets() { if command -v curl >/dev/null 2>&1; then curl -fsSL --retry 2 "$1"; else wget -q -O - "$1"; fi; }
sha256() { if command -v sha256sum >/dev/null 2>&1; then sha256sum "$1" | cut -d' ' -f1; else shasum -a 256 "$1" | cut -d' ' -f1; fi; }
major() { "$1" -version 2>&1 | sed -n 's/.*version "\([0-9]*\)\.\{0,1\}\([0-9]*\).*/\1 \2/p' | head -1 | { read a b; [ "$a" = 1 ] && echo "$b" || echo "${a:-0}"; }; }
JAVA=""
for c in "${JAVA_HOME:+$JAVA_HOME/bin/java}" "$RT/jre/bin/java" "$RT/jre/Contents/Home/bin/java" "$(command -v java 2>/dev/null)"; do
  [ -n "$c" ] && [ -x "$c" ] && [ "$(major "$c")" -ge "$NEED" ] 2>/dev/null && { JAVA="$c"; break; }
done
if [ -z "$JAVA" ]; then
  B=$(ls "$ROOT"/runtimes/*"$OS"*"$AR"*.tar.gz 2>/dev/null | head -1)
  if [ -n "$B" ]; then log "Installing the Java that came with this edition (no internet needed)..."; rm -rf "$RT/jre" "$RT/jre-tmp"; mkdir -p "$RT/jre-tmp" && tar -xzf "$B" -C "$RT/jre-tmp" && mv "$RT/jre-tmp"/* "$RT/jre"; rm -rf "$RT/jre-tmp"
    for c in "$RT/jre/bin/java" "$RT/jre/Contents/Home/bin/java"; do [ -x "$c" ] && [ "$(major "$c")" -ge "$NEED" ] 2>/dev/null && JAVA="$c" && break; done; fi
fi
if [ -z "$JAVA" ]; then
  log "Java $NEED not found - downloading the free Temurin JRE (about 50 MB, one time)..."
  J=$(gets "https://api.adoptium.net/v3/assets/latest/$NEED/hotspot?architecture=$AR&image_type=jre&os=$OS" 2>/dev/null)
  PAIR=$(echo "$J" | tr -d '\n' | sed -n 's/.*"checksum" *: *"\([0-9a-fA-F]\{64\}\)"[^{}]*"link" *: *"\([^"]*\.tar\.gz\)".*/\1 \2/p')
  SUM=${PAIR%% *}; LINK=${PAIR#* }; [ "$PAIR" = "" ] && LINK=""
  if [ -n "$LINK" ] && get "$LINK" "$RT/jre.tgz" 2>/dev/null; then
    if [ -z "$SUM" ] || [ "$(sha256 "$RT/jre.tgz")" = "$SUM" ]; then
      rm -rf "$RT/jre" "$RT/jre-tmp"; mkdir -p "$RT/jre-tmp" && tar -xzf "$RT/jre.tgz" -C "$RT/jre-tmp" && mv "$RT/jre-tmp"/* "$RT/jre"; rm -rf "$RT/jre-tmp"
    else log "The Java download did not match its checksum - NOT used."; fi
    rm -f "$RT/jre.tgz"
  else log "Could not download Java (offline?)."; fi
  for c in "$RT/jre/bin/java" "$RT/jre/Contents/Home/bin/java"; do [ -x "$c" ] && [ "$(major "$c")" -ge "$NEED" ] 2>/dev/null && JAVA="$c" && break; done
fi
EXTRA=""
SUMMARY=""; row() { SUMMARY="$SUMMARY
  $(printf '%-22s %-10s %s' "$1" "$2" "$3")"; }
BLOCK=0
[ -n "$JAVA" ] && row "Java $NEED+" OK "$JAVA" || { row "Java $NEED+" BLOCKED "could not be installed (internet?)"; BLOCK=1; }
SYSNODE=$(command -v node 2>/dev/null); SYSMVN=$(command -v mvn 2>/dev/null)
if [ "$BT" = "true" ] && [ -n "$SYSNODE" ] && command -v npm >/dev/null 2>&1 && [ "$("$SYSNODE" -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)" -ge 18 ]; then row "Node.js + npm" OK "already installed - not touched"; BT_NODE=skip; fi
if [ "$BT" = "true" ] && [ -n "$SYSMVN" ]; then row "Maven" OK "already installed - not touched"; BT_MVN=skip; fi
[ "$BT" != "true" ] && row "Node.js/npm/Maven" SKIPPED "not needed to run this edition"
command -v docker >/dev/null 2>&1 && row "Docker" OK "found (optional)" || row "Docker" SKIPPED "not needed - runs without Docker"
if [ "$BT" = "true" ]; then
  [ "$BT_NODE" = skip ] || BT_NODE=install
  [ "$BT_MVN" = skip ] || BT_MVN=install
  ND="$RT/node-v$NV-$NOS-$NAR"
  if [ "$BT_NODE" = install ] && [ ! -x "$ND/bin/node" ]; then
    log "Downloading Node.js $NV ..."; F="node-v$NV-$NOS-$NAR.tar.gz"
    WANT=$(gets "https://nodejs.org/dist/v$NV/SHASUMS256.txt" 2>/dev/null | grep " $F\$" | cut -d' ' -f1)
    if get "https://nodejs.org/dist/v$NV/$F" "$RT/node.tgz" 2>/dev/null && [ -n "$WANT" ] && [ "$(sha256 "$RT/node.tgz")" = "$WANT" ]; then tar -xzf "$RT/node.tgz" -C "$RT"; else log "Node.js was not installed (download or checksum problem)."; fi
    rm -f "$RT/node.tgz"
  fi
  [ "$BT_NODE" = install ] && [ -d "$ND/bin" ] && { EXTRA="$ND/bin:$EXTRA"; row "Node.js + npm" INSTALLED "$ND"; }
  MD="$RT/apache-maven-$MV"
  if [ "$BT_MVN" = install ] && [ ! -x "$MD/bin/mvn" ]; then
    log "Downloading Maven $MV ..."; U="https://archive.apache.org/dist/maven/maven-3/$MV/binaries/apache-maven-$MV-bin.tar.gz"
    WANT=$(gets "$U.sha512" 2>/dev/null | grep -o '[0-9a-f]\{128\}' | head -1)
    if get "$U" "$RT/maven.tgz" 2>/dev/null && [ -n "$WANT" ] && [ "$(sha512sum "$RT/maven.tgz" 2>/dev/null | cut -d' ' -f1 || shasum -a 512 "$RT/maven.tgz" | cut -d' ' -f1)" = "$WANT" ]; then tar -xzf "$RT/maven.tgz" -C "$RT"; else log "Maven was not installed (download or checksum problem)."; fi
    rm -f "$RT/maven.tgz"
  fi
  [ "$BT_MVN" = install ] && [ -d "$MD/bin" ] && { EXTRA="$MD/bin:$EXTRA"; row "Maven" INSTALLED "$MD"; }
fi
# Edge: must exist and be recent. Linux/macOS cannot update it without administrator rights, so an old Edge is reported and refused.
EDGE=$(command -v microsoft-edge 2>/dev/null || command -v microsoft-edge-stable 2>/dev/null)
[ -z "$EDGE" ] && [ "$OS" = mac ] && [ -d "/Applications/Microsoft Edge.app" ] && EDGE="/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"
MINEDGE=$(cfg edge.min.version 143)
if [ -z "$EDGE" ]; then row "Microsoft Edge" BLOCKED "not found - install from https://www.microsoft.com/edge"; BLOCK=1
else EV=$("$EDGE" --version 2>/dev/null | grep -o '[0-9]\{2,3\}\.' | head -1 | tr -d .)
  if [ -n "$EV" ] && [ "$EV" -lt "$MINEDGE" ] 2>/dev/null; then row "Microsoft Edge" BLOCKED "version $EV is too old (need $MINEDGE+): update Edge, then start again"; BLOCK=1; else row "Microsoft Edge" OK "version ${EV:-?}"; fi; fi
FREE=$(df -k "$ROOT" 2>/dev/null | awk 'NR==2{print $4}'); [ -n "$FREE" ] && [ "$FREE" -lt 1048576 ] && row "Disk space" WARN "less than 1 GB free" || row "Disk space" OK enough
echo; echo "  PC check"; echo "  --------"; echo "$SUMMARY"; echo; echo "$SUMMARY" >> "$LOG"
{ echo "JAVA_EXE='$JAVA'"; [ -n "$EXTRA" ] && echo "PATH='$EXTRA'\"\$PATH\"; export PATH"; } > "$RT/env.sh"
[ "$BLOCK" = 0 ] && exit 0
log "Something above is BLOCKED - fix it and start again."; exit 1
