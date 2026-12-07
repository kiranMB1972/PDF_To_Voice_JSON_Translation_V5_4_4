#!/bin/sh
# Starts the Games microservice (8095) in the background, then the main app (8089); the app opens Microsoft Edge.
# V4.4: uses $MAVEN_HOME/bin/mvn, else mvn on PATH, else the bundled Maven Wrapper (./mvnw). USE_MAVEN_WRAPPER=1 forces the wrapper.
cd "$(dirname "$0")"
MVN=""
if [ "$USE_MAVEN_WRAPPER" != "1" ]; then
  for c in "${MAVEN_HOME:+$MAVEN_HOME/bin/mvn}" "${M2_HOME:+$M2_HOME/bin/mvn}" "$(command -v mvn 2>/dev/null)"; do
    if [ -n "$c" ] && [ -x "$c" ] && "$c" -q -N validate >/dev/null 2>&1; then MVN="$c"; break; fi
  done
fi
[ -z "$MVN" ] && MVN=./mvnw
echo "Maven: $MVN"
"$MVN" -q -f games-service/pom.xml spring-boot:run &
"$MVN" -q -f language-service/pom.xml spring-boot:run &
"$MVN" -q -f coastal-language-service/pom.xml spring-boot:run &      # V4.4.3: Tulu, Sanskrit, Konkani, Arabic, Persian (8097)
[ -x ./prewarm.sh ] && ./prewarm.sh &                                 # V5.2.2: shows what DARCL's start-up pre-translation did
"$MVN" -q spring-boot:run
