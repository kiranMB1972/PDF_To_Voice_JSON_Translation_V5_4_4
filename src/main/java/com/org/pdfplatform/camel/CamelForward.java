/* V5.0.2 - NEW (package camel): small shared helper for the thin proxy controllers of the new Camel microservices (doc cache 8103, warm-up 8104). */
package com.org.pdfplatform.camel;

import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.concurrent.CompletableFuture;

/** Same pattern as FeedProxyController: fully asynchronous (the servlet thread is released at once); a service that is not running answers 503 with a plain code the page understands. */
public final class CamelForward {
    private static final HttpClient HTTP = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).connectTimeout(Duration.ofMillis(800)).build();
    private final String base, code;
    private final Duration timeout;

    public CamelForward(String base, String offlineCode, long timeoutMs) {
        this.base = base.replaceAll("/+$", "");
        this.code = offlineCode;
        this.timeout = Duration.ofMillis(Math.max(500, timeoutMs));
    }

    public CompletableFuture<ResponseEntity<String>> get(String pathAndQuery) { return send("GET", pathAndQuery, null); }

    public CompletableFuture<ResponseEntity<String>> post(String path, String body) { return send("POST", path, body); }

    public CompletableFuture<ResponseEntity<String>> delete(String path) { return send("DELETE", path, null); }

    private CompletableFuture<ResponseEntity<String>> send(String method, String path, String body) {
        try {
            HttpRequest.Builder rb = HttpRequest.newBuilder(URI.create(base + path)).timeout(timeout);
            HttpRequest req = switch (method) {
                case "POST" -> rb.header("Content-Type", "application/json; charset=utf-8").POST(HttpRequest.BodyPublishers.ofString(body == null ? "{}" : body, StandardCharsets.UTF_8)).build();
                case "DELETE" -> rb.DELETE().build();
                default -> rb.GET().build();
            };
            return HTTP.sendAsync(req, HttpResponse.BodyHandlers.ofByteArray())
                    .<ResponseEntity<String>>thenApply(r -> ResponseEntity.status(r.statusCode()).contentType(MediaType.APPLICATION_JSON).body(new String(r.body(), StandardCharsets.UTF_8)))
                    .exceptionally(e -> offline());
        } catch (IllegalArgumentException e) {
            return CompletableFuture.completedFuture(offline());
        }
    }

    private ResponseEntity<String> offline() {
        return ResponseEntity.status(503).contentType(MediaType.APPLICATION_JSON).body("{\"code\":\"" + code + "\",\"error\":\"This Camel service is not running\","
                + "\"userGuidance\":\"Everything keeps working without it. Start everything with Run_All.bat to use the Camel services.\"}");
    }
}
