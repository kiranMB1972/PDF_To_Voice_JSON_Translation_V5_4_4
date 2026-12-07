# @mode background  @priority low
# After the start: every JUnit test runs once, only when a Java file changed since the last run. Result: logs/junit-summary.txt
cd "$WEBNINE_ROOT" || exit 0; S="${PDFVOICE_HOME:-$HOME/.pdfvoice}/junit-last-run.stamp"; mkdir -p logs
[ -f "$S" ] && [ -z "$(find . -name "*.java" -newer "$S" -not -path "*/target/*" | head -1)" ] && exit 0
MVN=$(command -v mvn || echo ./mvnw); : > logs/junit-summary.txt
for p in games-service coastal-language-service language-service camel-json-services .; do [ -f "$p/pom.xml" ] || continue; if "$MVN" -q -f "$p/pom.xml" test >> logs/junit-last.log 2>&1; then echo "  passed   $p" >> logs/junit-summary.txt; else echo "  FAILED   $p" >> logs/junit-summary.txt; fi; done
touch "$S"
