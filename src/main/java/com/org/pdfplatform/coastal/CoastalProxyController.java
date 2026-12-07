package com.org.pdfplatform.coastal;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.concurrent.CompletableFuture;

/**
 * The page talks to ONE address (this application); the Coastal Language microservice (Tulu, Sanskrit, Konkani, Arabic, Persian - folder
 * coastal-language-service, port 8097) is reached from here, directly or through Kong. Only its five paths are forwarded.
 * When the service is not running the page still works for every other language; the answer then says how to start it.
 */
@RestController
@RequestMapping("/api/v1/coastal")
public class CoastalProxyController {

    private final HttpClient http = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).connectTimeout(Duration.ofSeconds(3)).build();
    private final String base;
    private final Duration timeout;

    public CoastalProxyController(@Value("${coastal.service.url:http://localhost:8097/api/v1/coastal}") String base,
                                  @Value("${coastal.service.timeout-ms:300000}") long timeoutMs) {
        this.base = base.replaceAll("/+$", "");
        this.timeout = Duration.ofMillis(Math.max(1000, timeoutMs));
    }

    @GetMapping("/languages")
    public CompletableFuture<ResponseEntity<String>> languages() { return forward("GET", "/languages", null); }

    @GetMapping("/status")
    public CompletableFuture<ResponseEntity<String>> status() { return forward("GET", "/status", null); }

    @PostMapping("/translate")
    public CompletableFuture<ResponseEntity<String>> translate(@RequestBody String body) { return forward("POST", "/translate", body); }

    @PostMapping("/script")
    public CompletableFuture<ResponseEntity<String>> script(@RequestBody String body) { return forward("POST", "/script", body); }

    @PostMapping("/detect")
    public CompletableFuture<ResponseEntity<String>> detect(@RequestBody String body) { return forward("POST", "/detect", body); }

    /**
     * V4.4.4.2: fully asynchronous - the servlet thread is released at once and the answer is delivered when the service replies
     * (HttpClient.sendAsync + CompletableFuture), so slow translations never hold the threads that serve the page itself (a refresh stays instant).
     */
    CompletableFuture<ResponseEntity<String>> forward(String method, String path, String body) {
        try {
            HttpRequest.Builder rb = HttpRequest.newBuilder(URI.create(base + path)).timeout(timeout);
            HttpRequest req = "POST".equals(method)
                    ? rb.header("Content-Type", "application/json; charset=utf-8").POST(HttpRequest.BodyPublishers.ofString(body == null ? "{}" : body, StandardCharsets.UTF_8)).build()
                    : rb.GET().build();
            return http.sendAsync(req, HttpResponse.BodyHandlers.ofByteArray())
                    .<ResponseEntity<String>>thenApply(r -> ResponseEntity.status(r.statusCode()).contentType(MediaType.APPLICATION_JSON).body(new String(r.body(), StandardCharsets.UTF_8)))
                    .exceptionally(e -> offline(rootMessage(e)));
        } catch (IllegalArgumentException e) {
            return CompletableFuture.completedFuture(offline(e.getClass().getSimpleName() + (e.getMessage() == null ? "" : ": " + e.getMessage())));
        }
    }

    private static String rootMessage(Throwable e) {
        Throwable t = e;
        while (t.getCause() != null && t.getCause() != t) {
            t = t.getCause();
        }
        return t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage());
    }

    private static ResponseEntity<String> offline(String why) {
        String json = "{\"code\":\"COASTAL_SERVICE_OFFLINE\",\"error\":\"The Coastal Language service (Tulu, Sanskrit, Konkani, Arabic, Persian translation) is not running\","
                + "\"userGuidance\":\"Start it with ApplicationRun.bat (it opens the window 'Coastal Language service (8097)') or: mvn -f coastal-language-service/pom.xml spring-boot:run. Reading, script preview and voices keep working without it.\","
                + "\"detail\":\"" + why.replace("\\", "\\\\").replace("\"", "'").replace("\n", " ") + "\"}";
        return ResponseEntity.status(503).contentType(MediaType.APPLICATION_JSON).body(json);
    }
}
