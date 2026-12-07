# Entertainment Games microservice (port from $PORT / GAMES_PORT, default 8095).
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /app
COPY pom.xml .
RUN mvn -q -B -DskipTests dependency:go-offline
COPY src ./src
RUN mvn -q -B -DskipTests clean package

FROM eclipse-temurin:21-jre
WORKDIR /app
COPY --from=build /app/target/*.jar /app/app.jar
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=70 -XX:+UseSerialGC"
EXPOSE 8095
ENTRYPOINT ["sh", "-c", "GAMES_PORT=${PORT:-${GAMES_PORT:-8095}} exec java -jar /app/app.jar"]
