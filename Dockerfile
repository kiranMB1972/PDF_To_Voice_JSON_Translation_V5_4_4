# Main application (port from $PORT, default 8089) - used by Render and by any Docker host.
# Build stage: Maven compiles the Java (tests are run in CI / on your PC with "npm test" and "mvn test", not while building the image).
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /app
COPY pom.xml .
RUN mvn -q -B -DskipTests dependency:go-offline
COPY src ./src
RUN mvn -q -B -DskipTests clean package

# Run stage: a small Java 21 runtime.
FROM eclipse-temurin:21-jre
WORKDIR /app
COPY --from=build /app/target/*.jar /app/app.jar
# On a server nobody should see a browser start; the page is opened by the visitors.
ENV APP_AUTO_OPEN_BROWSER=false \
    JOBS_RABBITMQ_ENABLED=false \
    JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=70 -XX:+UseSerialGC"
EXPOSE 8089
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
