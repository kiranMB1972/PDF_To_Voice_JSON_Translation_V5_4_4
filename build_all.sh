#!/bin/sh
# V5.3.3.1 - NEW. Linux / macOS twin of Build_all.bat: pre-build hooks -> the Java parts -> post-build hooks (JUnit test cases compiled, vault refreshed).
#   SKIP_NPM=1 skips the npm step, SKIP_JUNIT=1 skips the JUnit compile hook. Only this file and run_all.sh are run by hand.
cd "$(dirname "$0")" || exit 1; ROOT="$(pwd)"
sh scripts/hooks.sh pre-build "$ROOT"
MVN=""; for c in "${MAVEN_HOME:+$MAVEN_HOME/bin/mvn}" "$(command -v mvn 2>/dev/null)"; do [ -n "$c" ] && [ -x "$c" ] && { MVN="$c"; break; }; done; [ -z "$MVN" ] && MVN=./mvnw
if [ "$SKIP_NPM" != 1 ] && command -v npm >/dev/null 2>&1; then npm install --no-audit --no-fund && npm run -s check:oldedge && npm run -s build:web || { echo "NPM STEP FAILED - SKIP_NPM=1 builds without it"; exit 1; }; fi
for p in games-service coastal-language-service language-service; do echo "===== Maven: $p ====="; "$MVN" -q -f "$p/pom.xml" -U clean install -DskipTests || { echo "BUILD FAILED: $p"; exit 1; }; done
echo "===== Maven: Camel JSON services (optional) ====="; "$MVN" -q -f camel-json-services/pom.xml -U clean package -DskipTests || echo "WARNING: the Camel JSON services did not build - the main app is built anyway."
echo "===== Maven: main app ====="; "$MVN" -q -f pom.xml -U clean install -DskipTests -Dmaven.install.skip=true || { echo "MAIN APP BUILD FAILED"; exit 1; }
echo "ALL BUILDS SUCCESS."
sh scripts/hooks.sh post-build "$ROOT"
exit 0
