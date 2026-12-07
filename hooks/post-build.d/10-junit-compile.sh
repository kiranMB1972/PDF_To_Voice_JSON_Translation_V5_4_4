# @mode background  @priority low
# After every build: the JUnit test cases of every Java part are compiled (never stops the build).
[ "$SKIP_JUNIT" = 1 ] && exit 0
cd "$WEBNINE_ROOT" || exit 0
MVN=$(command -v mvn || echo ./mvnw)
for p in games-service coastal-language-service language-service camel-json-services .; do [ -f "$p/pom.xml" ] && { "$MVN" -q -f "$p/pom.xml" test-compile || echo "WARNING: JUnit test cases of $p do not compile"; }; done
exit 0
