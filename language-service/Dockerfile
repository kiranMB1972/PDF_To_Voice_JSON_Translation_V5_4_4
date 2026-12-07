# Language Service: dictionaries (bundled), spell check, OCR with Tesseract, AI proofreading with Spring AI. Port from $PORT (default 8096).
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /app
COPY pom.xml .
RUN mvn -q -B -DskipTests dependency:go-offline
COPY src ./src
RUN mvn -q -B -DskipTests clean package

FROM eclipse-temurin:21-jre
RUN apt-get update && apt-get install -y --no-install-recommends tesseract-ocr tesseract-ocr-eng tesseract-ocr-kan tesseract-ocr-tam tesseract-ocr-tel \
    tesseract-ocr-mal tesseract-ocr-urd tesseract-ocr-hin tesseract-ocr-mar tesseract-ocr-spa tesseract-ocr-fra \
    tesseract-ocr-ara tesseract-ocr-fas tesseract-ocr-san curl && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build /app/target/*.jar /app/app.jar
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=70 -XX:+UseSerialGC" OMP_THREAD_LIMIT=1
EXPOSE 8096
HEALTHCHECK --interval=20s --timeout=5s --retries=5 CMD curl -fsS http://localhost:${PORT:-8096}/actuator/health || exit 1
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
