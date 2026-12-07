/* Changes only for 'Translate JSON & speak', 'Translate all pages in background' buttons microservices */
package com.org.pdfplatform.feed;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.concurrent.CompletableFuture;

/**
 * V5.0.1 - NEW (nothing else changed). The page talks to ONE address (this application); the Camel JSON services (folder camel-json-services,
 * gateway on port 8098) are reached from here. Used ONLY by the buttons "Translate JSON & speak" and "Translate all pages in background"
 * (js/camel-feed.js). When the Camel services are not running the answer is 503 and the two buttons simply work as before (Edge in the browser).
 * Same pattern as CoastalProxyController: fully asynchronous, the servlet thread is released at once.
 */
@RestController
@RequestMapping("/api/v1/feed")
public class FeedProxyController {

    private final HttpClient http = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).connectTimeout(Duration.ofSeconds(2)).build();
    private final String base;
    private final Duration timeout;

    public FeedProxyController(@Value("${camel-json.gateway-url:http://localhost:8098/api/v1/feed}") String base,
                               @Value("${camel-json.timeout-ms:20000}") long timeoutMs) {
        this.base = base.replaceAll("/+$", "");
        this.timeout = Duration.ofMillis(Math.max(1000, timeoutMs));
    }

    @PostMapping("/jobs")
    public CompletableFuture<ResponseEntity<String>> create(@RequestBody String body) { return forward("POST", "/jobs", body); }

    @GetMapping("/jobs/{id}")
    public CompletableFuture<ResponseEntity<String>> poll(@PathVariable("id") String id, @RequestParam(name = "since", defaultValue = "0") int since) {
        return forward("GET", "/jobs/" + URLEncoder.encode(id, StandardCharsets.UTF_8) + "?since=" + Math.max(0, since), null);
    }

    @DeleteMapping("/jobs/{id}")
    public CompletableFuture<ResponseEntity<String>> cancel(@PathVariable("id") String id) { return forward("DELETE", "/jobs/" + URLEncoder.encode(id, StandardCharsets.UTF_8), null); }

    @PostMapping("/cache")
    public CompletableFuture<ResponseEntity<String>> cache(@RequestBody String body) { return forward("POST", "/cache", body); }

    @GetMapping("/status")
    public CompletableFuture<ResponseEntity<String>> status() { return forward("GET", "/status", null); }

    CompletableFuture<ResponseEntity<String>> forward(String method, String path, String body) {
        try {
            HttpRequest.Builder rb = HttpRequest.newBuilder(URI.create(base + path)).timeout(timeout);
            HttpRequest req = switch (method) {
                case "POST" -> rb.header("Content-Type", "application/json; charset=utf-8").POST(HttpRequest.BodyPublishers.ofString(body == null ? "{}" : body, StandardCharsets.UTF_8)).build();
                case "DELETE" -> rb.DELETE().build();
                default -> rb.GET().build();
            };
            return http.sendAsync(req, HttpResponse.BodyHandlers.ofByteArray())
                    .<ResponseEntity<String>>thenApply(r -> ResponseEntity.status(r.statusCode()).contentType(MediaType.APPLICATION_JSON).body(new String(r.body(), StandardCharsets.UTF_8)))
                    .exceptionally(e -> offline());
        } catch (IllegalArgumentException e) {
            return CompletableFuture.completedFuture(offline());
        }
    }

    private static ResponseEntity<String> offline() {
        return ResponseEntity.status(503).contentType(MediaType.APPLICATION_JSON).body("{\"code\":\"CAMEL_JSON_OFFLINE\",\"error\":\"The Camel JSON services are not running\","
                + "\"userGuidance\":\"The JSON buttons keep working with the Microsoft Edge translator. Start everything with Run_All.bat to use the Camel services (cache + parallel pages).\"}");
    }
}
