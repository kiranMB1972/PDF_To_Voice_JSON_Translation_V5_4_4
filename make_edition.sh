#!/bin/sh
# V4.4.4.4.2 - same as Make_Edition.bat for Linux/Mac:  ./make_edition.sh school
ED="${1:-general}"; R="$(cd "$(dirname "$0")" && pwd)"; O="$R/dist/PDF_Voice_$ED"
[ -f "$R/config/editions/$ED.properties" ] || { echo "No such edition: $ED"; ls "$R/config/editions"; exit 1; }
rm -rf "$O"; mkdir -p "$O/config"
cp "$R/target/pdf-voice-and-games-5.1.0.jar" "$O/pdf-voice.jar" || { echo "Run the Maven build first"; exit 1; }
for s in games-service coastal-language-service language-service; do
  f=$(ls "$R/$s/target/$s-"*.jar 2>/dev/null | grep -v '\.original$' | head -1); cp "$f" "$O/$s.jar" || exit 1
done
# Changes only for 'Translate JSON & speak', 'Translate all pages in background' buttons microservices
# V5.0.1: the Camel JSON services (optional)
# Changes only for the new Camel microservices (V5.0.2): + camel-json-lane camel-json-doccache camel-json-warmup
for s in camel-json-cache camel-json-translator camel-json-gateway camel-json-lane camel-json-doccache camel-json-warmup; do [ -f "$R/camel-json-services/$s/target/$s.jar" ] && cp "$R/camel-json-services/$s/target/$s.jar" "$O/$s.jar"; done
cp "$R/config/editions/$ED.properties" "$O/config/application.properties"
cp "$R/config/blocked-words.txt" "$O/config/"
cp "$R/config/prerequisites.properties" "$R/config/robot.properties" "$O/config/"
cp "$R/scripts/prepare_prerequisites.sh" "$R/scripts/run.sh" "$R/scripts/stop.sh" "$R/scripts/Prepare_Prerequisites.ps1" "$R/scripts/Application_run_jar.bat" "$O/"
mv "$O/Application_run_jar.bat" "$O/Application_run.bat"
cp "$R/robot/robot.jar" "$R/scripts/Stop_Edition.bat" "$O/"
[ -d "$R/bundled-runtimes" ] && mkdir -p "$O/runtimes" && cp "$R/bundled-runtimes/"*.zip "$R/bundled-runtimes/"*.tar.gz "$O/runtimes/" 2>/dev/null
chmod +x "$O"/*.sh; echo "Done: $O"
