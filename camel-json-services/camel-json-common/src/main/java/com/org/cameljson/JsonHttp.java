/* Changes only for 'Translate JSON & speak', 'Translate all pages in background' buttons microservices */
package com.org.cameljson;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;

/** One small JSON-over-HTTP helper for the Camel JSON services (plain JDK HttpClient - no extra library, no extra port).
 *  Every call has a timeout; a service that is not running gives an IOException the caller turns into "not available". */
public final class JsonHttp {
    private final HttpClient http = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).connectTimeout(Duration.ofSeconds(2)).build();
    private final ObjectMapper mapper;

    public JsonHttp(ObjectMapper mapper) { this.mapper = mapper; }

    public ObjectMapper mapper() { return mapper; }

    public JsonNode get(String url, long timeoutMs) throws IOException {
        return send(HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofMillis(timeoutMs)).GET().build());
    }

    public JsonNode post(String url, Object body, long timeoutMs) throws IOException {
        String json = body instanceof String s ? s : mapper.writeValueAsString(body);
        return send(HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofMillis(timeoutMs))
                .header("Content-Type", "application/json; charset=utf-8")
                .POST(HttpRequest.BodyPublishers.ofString(json, StandardCharsets.UTF_8)).build());
    }

    private JsonNode send(HttpRequest req) throws IOException {
        try {
            HttpResponse<String> r = http.send(req, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            if (r.statusCode() / 100 != 2) throw new IOException("HTTP " + r.statusCode() + " from " + req.uri());
            String b = r.body();
            return b == null || b.isBlank() ? mapper.createObjectNode() : mapper.readTree(b);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IOException("interrupted", e);
        } catch (IllegalArgumentException e) {
            throw new IOException(e.getMessage(), e);
        }
    }
}
