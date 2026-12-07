package com.org.coastal.web;

import com.org.coastal.engine.HttpPort;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Map;

/** java.net.http, HTTP/1.1 (Ollama does not answer the HTTP/2 upgrade), called from virtual threads. */
public class JdkHttpPort implements HttpPort {

    private final HttpClient client = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).connectTimeout(Duration.ofSeconds(8)).build();

    @Override
    public Response get(String url, Map<String, String> headers) throws IOException {
        HttpRequest.Builder rb = HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(20)).GET();
        headers.forEach(rb::header);
        return send(rb.build());
    }

    @Override
    public Response postJson(String url, Map<String, String> headers, String json, int readTimeoutMs) throws IOException {
        HttpRequest.Builder rb = HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofMillis(Math.max(1000, readTimeoutMs)))
                .header("Content-Type", "application/json; charset=utf-8");
        headers.forEach(rb::header);
        return send(rb.POST(HttpRequest.BodyPublishers.ofString(json, StandardCharsets.UTF_8)).build());
    }

    private Response send(HttpRequest request) throws IOException {
        try {
            HttpResponse<byte[]> r = client.send(request, HttpResponse.BodyHandlers.ofByteArray());
            return new Response(r.statusCode(), new String(r.body(), StandardCharsets.UTF_8));
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IOException("The request was cancelled", e);
        }
    }
}
