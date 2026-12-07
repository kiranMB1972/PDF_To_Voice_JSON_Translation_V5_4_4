#!/bin/sh
# ADMIN (Linux/macOS with internet): same offline-bundle/ as Make_Offline_Bundle.bat. The bundle holds WINDOWS archives (the clients are Windows 10/11);
# the Maven repository and npm cache inside are OS-independent. Needs: JDK 21, Maven (or ./mvnw), Node+npm, curl.
#   ./make_offline_bundle.sh [--with-docker] [--dry-run]
R="$(cd "$(dirname "$0")" && pwd)"; O="$R/offline-bundle"; DRY=0; DOCKER=0
for a in "$@"; do case "$a" in --dry-run) DRY=1;; --with-docker) DOCKER=1;; esac; done
say() { echo "[bundle] $1"; }
JAVA=$(sed -n 's:.*<java.version>[[:space:]]*\([0-9]*\)[[:space:]]*</java.version>.*:\1:p' "$R/pom.xml" | head -1); JAVA=${JAVA:-21}
NODE=$(sed -n 's:.*<node.version>[[:space:]]*v\{0,1\}\([0-9.]*\)[[:space:]]*</node.version>.*:\1:p' "$R/pom.xml" | head -1); NODE=${NODE:-20.18.0}
MVN=$(sed -n 's:.*apache-maven/\([0-9.]*\)/.*:\1:p' "$R/.mvn/wrapper/maven-wrapper.properties" 2>/dev/null | head -1); MVN=${MVN:-3.9.9}
say "from pom.xml: Java $JAVA, Node.js $NODE, Maven $MVN"
[ $DRY = 1 ] && { say "dry run - plan: JRE+JDK (windows x64), node-v$NODE-win-x64.zip, apache-maven-$MVN-bin.zip$( [ $DOCKER = 1 ] && echo ', Docker Desktop installer'), m2-repo for 4 poms, npm-cache"; exit 0; }
mkdir -p "$O/tools" "$O/runtimes" "$O/m2-repo" "$O/npm-cache" "$O/docker" "$R/bundled-runtimes"
sha256() { if command -v sha256sum >/dev/null 2>&1; then sha256sum "$1" | cut -d' ' -f1; else shasum -a 256 "$1" | cut -d' ' -f1; fi; }
get() { [ -f "$2" ] && return 0; curl -fsSL --retry 2 -o "$2" "$1"; }
for kind in jre jdk; do
  J=$(curl -fsSL "https://api.adoptium.net/v3/assets/latest/$JAVA/hotspot?architecture=x64&image_type=$kind&os=windows") || { say "Adoptium not reachable"; exit 1; }
  PAIR=$(echo "$J" | tr -d '\n' | sed -n 's/.*"checksum" *: *"\([0-9a-fA-F]\{64\}\)"[^{}]*"link" *: *"\([^"]*\.zip\)".*/\1 \2/p'); SUM=${PAIR%% *}; LINK=${PAIR#* }
  D=tools; [ $kind = jre ] && D=runtimes; F="$O/$D/temurin-$JAVA-$kind-windows-x64.zip"; say "Java $kind ..."; get "$LINK" "$F" || exit 1
  [ "$(sha256 "$F")" = "$SUM" ] || { rm -f "$F"; say "$kind checksum mismatch"; exit 1; }
done
cp "$O/runtimes/temurin-$JAVA-jre-windows-x64.zip" "$R/bundled-runtimes/"
say "Node.js $NODE ..."; NZ="$O/tools/node-v$NODE-win-x64.zip"; get "https://nodejs.org/dist/v$NODE/node-v$NODE-win-x64.zip" "$NZ" || exit 1
WANT=$(curl -fsSL "https://nodejs.org/dist/v$NODE/SHASUMS256.txt" | grep " node-v$NODE-win-x64.zip\$" | cut -d' ' -f1); [ "$(sha256 "$NZ")" = "$WANT" ] || { rm -f "$NZ"; say "Node checksum mismatch"; exit 1; }
say "Maven $MVN ..."; MZ="$O/tools/apache-maven-$MVN-bin.zip"; MU="https://archive.apache.org/dist/maven/maven-3/$MVN/binaries/apache-maven-$MVN-bin.zip"; get "$MU" "$MZ" || exit 1
WANT=$(curl -fsSL "$MU.sha512" | grep -o '[0-9a-f]\{128\}' | head -1); GOT=$(sha512sum "$MZ" 2>/dev/null | cut -d' ' -f1 || shasum -a 512 "$MZ" | cut -d' ' -f1); [ "$GOT" = "$WANT" ] || { rm -f "$MZ"; say "Maven checksum mismatch"; exit 1; }
[ $DOCKER = 1 ] && { say "Docker Desktop installer (large) ..."; get "https://desktop.docker.com/win/main/amd64/Docker%20Desktop%20Installer.exe" "$O/docker/Docker Desktop Installer.exe"; }
MVNX=$(command -v mvn || echo "$R/mvnw")
for mod in . games-service coastal-language-service language-service EditionStudio; do
  [ -f "$R/$mod/pom.xml" ] || continue; say "Maven dependencies of $mod ..."
  "$MVNX" -B -q -f "$R/$mod/pom.xml" -Dmaven.repo.local="$O/m2-repo" -Pnpm dependency:go-offline || "$MVNX" -B -q -f "$R/$mod/pom.xml" -Dmaven.repo.local="$O/m2-repo" dependency:go-offline || say "WARNING: $mod incomplete"
done
for d in "$R" "$R/workbench"; do [ -f "$d/package.json" ] && (cd "$d" && npm install --ignore-scripts --no-audit --no-fund --cache "$O/npm-cache"); done
say "DONE: $O (Windows clients find it automatically next to the edition, or in edition/offline)."
