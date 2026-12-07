package com.org.pdfplatform.prewarm;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.StreamSupport;

/**
 * V5.2.2 - NEW. The language hub (coastal-language-service, port 8097) as seen by the start-up pre-translation: which online engine has a key on this PC,
 * and one page through it. Plain JDK {@link HttpClient} (HTTP/1.1, keep-alive) - the pages of one run share one connection pool.
 */
public class HubClient {

    /** Online engines in the order the quick lane (js/v52-quick.js) uses them. */
    static final List<String> PREFER = List.of("google", "azure", "sarvam");

    /** The answer for one page. */
    public record Answer(boolean ok, String text, String engine, String code, String message) {
        static Answer fail(String code, String message) { return new Answer(false, null, null, code, message); }
    }

    private final String base;
    private final HttpClient http;
    private final ObjectMapper json = new ObjectMapper();
    private final Duration timeout;

    public HubClient(String base, Duration timeout) {
        this.base = base.replaceAll("/+$", "");
        this.timeout = timeout;
        this.http = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).connectTimeout(Duration.ofSeconds(3)).build();
    }

    /** Is the hub answering? */
    public boolean up() {
        try {
            HttpResponse<String> r = http.send(HttpRequest.newBuilder(URI.create(base + "/health")).timeout(Duration.ofSeconds(3)).GET().build(),
                    HttpResponse.BodyHandlers.ofString());
            return r.statusCode() == 200;
        } catch (IOException e) {
            return false;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return false;
        }
    }

    /** The first online engine with a key on this PC (google, azure, sarvam), or empty. */
    public Optional<String> onlineEngine() {
        try {
            HttpResponse<String> r = http.send(HttpRequest.newBuilder(URI.create(base + "/status")).timeout(Duration.ofSeconds(8)).GET().build(),
                    HttpResponse.BodyHandlers.ofString());
            if (r.statusCode() != 200) {
                return Optional.empty();
            }
            return pick(json.readTree(r.body()));
        } catch (IOException e) {
            return Optional.empty();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return Optional.empty();
        }
    }

    static Optional<String> pick(JsonNode status) {
        JsonNode engines = status == null ? null : status.get("engines");
        if (engines == null || !engines.isArray()) {
            return Optional.empty();
        }
        List<String> configured = StreamSupport.stream(engines.spliterator(), false)
                .filter(e -> e.path("configured").asBoolean(false))
                .map(e -> e.path("id").asText(""))
                .toList();
        return PREFER.stream().filter(configured::contains).findFirst();
    }

    /** One page through one engine. Never throws: a failure is an {@link Answer} with ok=false. */
    public Answer translate(String text, String source, String target, String engine) {
        try {
            String body = json.writeValueAsString(Map.of("text", text, "source", source == null ? "auto" : source, "target", target, "engine", engine));
            HttpResponse<String> r = http.send(HttpRequest.newBuilder(URI.create(base + "/translate")).timeout(timeout)
                    .header("Content-Type", "application/json").POST(HttpRequest.BodyPublishers.ofString(body)).build(), HttpResponse.BodyHandlers.ofString());
            JsonNode j = r.body() == null || r.body().isBlank() ? null : json.readTree(r.body());
            if (r.statusCode() == 200 && j != null && j.hasNonNull("translation") && !j.get("translation").asText().isBlank()) {
                return new Answer(true, j.get("translation").asText(), j.path("engine").asText(engine), null, null);
            }
            return Answer.fail(j == null ? "HTTP_" + r.statusCode() : j.path("code").asText("HTTP_" + r.statusCode()),
                    j == null ? "" : j.path("error").asText(""));
        } catch (IOException e) {
            return Answer.fail("NETWORK", e.getClass().getSimpleName() + ": " + e.getMessage());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return Answer.fail("INTERRUPTED", "stopped");
        }
    }
}
