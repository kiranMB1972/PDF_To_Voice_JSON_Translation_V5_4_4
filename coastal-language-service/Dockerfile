# Coastal Language microservice (Tulu, Sanskrit, Konkani, Arabic, Persian) - port from $PORT / COASTAL_PORT, default 8097.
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
EXPOSE 8097
ENTRYPOINT ["sh", "-c", "COASTAL_PORT=${PORT:-${COASTAL_PORT:-8097}} exec java -jar /app/app.jar"]
