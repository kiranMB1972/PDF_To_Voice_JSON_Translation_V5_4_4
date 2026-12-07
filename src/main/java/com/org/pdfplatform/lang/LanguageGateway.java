package com.org.pdfplatform.lang;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Map;

/**
 * The main application's door to the Language Service microservice. The address is either the service itself (http://localhost:8096/api/v1/lang)
 * or Kong in front of it (http://localhost:8000/lang) - the code is the same. Failures become {@link LangServiceException} with a code the page can explain.
 */
@Component
public class LanguageGateway {

    private final HttpClient http = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).connectTimeout(Duration.ofSeconds(4)).build();
    private final ObjectMapper mapper = new ObjectMapper();
    private final String base;
    private final Duration timeout;

    public LanguageGateway(@Value("${lang.service.url:http://localhost:8096/api/v1/lang}") String base,
                           @Value("${lang.service.timeout-ms:150000}") long timeoutMs) {
        this.base = base.replaceAll("/+$", "");
        this.timeout = Duration.ofMillis(timeoutMs);
    }

    public String baseUrl() { return base; }

    public JsonNode status() { return send(HttpRequest.newBuilder(URI.create(base + "/status")).timeout(Duration.ofSeconds(8)).GET().build()); }

    /** Reads the text of a page image. lang = kn, ta ... or kan+eng. */
    public JsonNode ocr(byte[] image, String lang, int psm) {
        String url = base + "/ocr?lang=" + URLEncoder.encode(lang == null || lang.isBlank() ? "en" : lang, StandardCharsets.UTF_8) + "&psm=" + psm;
        return send(HttpRequest.newBuilder(URI.create(url)).timeout(timeout).header("Content-Type", "application/octet-stream").POST(HttpRequest.BodyPublishers.ofByteArray(image)).build());
    }

    public JsonNode post(String path, Object body) {
        try {
            byte[] json = mapper.writeValueAsBytes(body);
            return send(HttpRequest.newBuilder(URI.create(base + path)).timeout(timeout).header("Content-Type", "application/json").POST(HttpRequest.BodyPublishers.ofByteArray(json)).build());
        } catch (IOException e) {
            throw new LangServiceException("LANG_BAD_REQUEST", 400, "The request could not be written", "Check the text sent.", e);
        }
    }

    private JsonNode send(HttpRequest req) {
        try {
            HttpResponse<byte[]> r = http.send(req, HttpResponse.BodyHandlers.ofByteArray());
            JsonNode json = r.body() == null || r.body().length == 0 ? null : mapper.readTree(r.body());
            if (r.statusCode() >= 200 && r.statusCode() < 300) return json;
            String code = json != null && json.hasNonNull("code") ? json.get("code").asText() : "LANG_SERVICE_ERROR";
            String msg = json != null && json.hasNonNull("error") ? json.get("error").asText() : "The language service answered HTTP " + r.statusCode();
            String how = json != null && json.hasNonNull("userGuidance") ? json.get("userGuidance").asText() : "Try again; if it repeats, look at the language service log.";
            throw new LangServiceException(code, r.statusCode() == 429 ? 429 : r.statusCode() >= 500 ? 503 : r.statusCode(), msg, how, null);
        } catch (LangServiceException e) {
            throw e;
        } catch (java.net.http.HttpTimeoutException e) {
            throw new LangServiceException("LANG_TIMEOUT", 504, "The language service did not answer in time", "Reading a page by picture can take a while on a slow computer. Try again, or lower the page resolution.", e);
        } catch (java.net.ConnectException e) {
            throw offline(e);
        } catch (IOException e) {
            if (e.getCause() instanceof java.net.ConnectException || (e.getMessage() != null && e.getMessage().toLowerCase().contains("connect"))) throw offline(e);
            throw new LangServiceException("LANG_SERVICE_ERROR", 503, "The language service could not be read: " + e.getMessage(), "Check that the language service is running.", e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new LangServiceException("LANG_SERVICE_ERROR", 503, "The request was cancelled", "Try again.", e);
        }
    }

    private LangServiceException offline(Throwable e) {
        return new LangServiceException("LANG_SERVICE_OFFLINE", 503, "The language service is not running (" + base + ")",
                "Start it:  docker compose -f docker-compose.microservices.yml up -d language-service   or   cd language-service && mvn spring-boot:run   (see HELPME.md).", e);
    }

    public Map<String, Object> offlineStatus() {
        return Map.of("service", "language-service", "available", false, "url", base);
    }
}
