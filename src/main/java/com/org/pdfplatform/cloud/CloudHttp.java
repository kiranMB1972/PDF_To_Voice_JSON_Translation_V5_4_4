package com.org.pdfplatform.cloud;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Map;

/**
 * One shared HTTP/1.1 client for the cloud engines: JSON POST with automatic retries (429 / 5xx / network errors) and back-off that
 * honours "Retry-After". Called from virtual threads, so waiting costs nothing.
 */
@Component
public class CloudHttp {

    private final HttpClient http;
    private final ObjectMapper mapper = new ObjectMapper();
    private final int maxRetries;
    private final long backoffMs;
    private final Duration timeout;

    public CloudHttp(@Value("${cloud.http.max-retries:3}") int maxRetries,
                     @Value("${cloud.http.backoff-ms:400}") long backoffMs,
                     @Value("${cloud.http.timeout-ms:60000}") long timeoutMs) {
        this.maxRetries = Math.max(0, maxRetries);
        this.backoffMs = Math.max(1, backoffMs);
        this.timeout = Duration.ofMillis(timeoutMs);
        this.http = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).connectTimeout(Duration.ofSeconds(10)).build();
    }

    public ObjectMapper mapper() { return mapper; }

    public JsonNode postJson(String engine, URI uri, Map<String, String> headers, Object body) {
        byte[] payload;
        try {
            payload = mapper.writeValueAsBytes(body);
        } catch (IOException e) {
            throw new CloudException(CloudException.BAD_REQUEST, 400, "The request could not be written", "Check the text sent to " + engine + ".", e);
        }
        CloudException last = null;
        for (int attempt = 0; attempt <= maxRetries; attempt++) {
            long wait = backoffMs << attempt;
            try {
                HttpRequest.Builder rb = HttpRequest.newBuilder(uri).timeout(timeout).header("Content-Type", "application/json; charset=utf-8");
                headers.forEach(rb::header);
                HttpResponse<byte[]> r = http.send(rb.POST(HttpRequest.BodyPublishers.ofByteArray(payload)).build(), HttpResponse.BodyHandlers.ofByteArray());
                int s = r.statusCode();
                if (s >= 200 && s < 300) {
                    return mapper.readTree(r.body());
                }
                String detail = snippet(r.body());
                if (s == 401 || s == 403) {
                    throw new CloudException(CloudException.KEY_INVALID, 502, engine + " refused the key (HTTP " + s + ")",
                            "Check the " + engine + " key (and region) in application.yml / the environment variable. " + detail);
                }
                if (s == 429 || s >= 500) {
                    last = new CloudException(s == 429 ? CloudException.RATE_LIMIT : CloudException.ENGINE_ERROR, s == 429 ? 429 : 502,
                            engine + (s == 429 ? " is busy or the quota is used up (HTTP 429)" : " had a problem (HTTP " + s + ")"),
                            s == 429 ? "Wait a minute and press Play again, or check the plan's quota. " + detail : "Try again in a moment. " + detail);
                    String ra = r.headers().firstValue("Retry-After").orElse(null);
                    if (ra != null && ra.matches("\\d{1,2}")) {
                        wait = Math.max(wait, Long.parseLong(ra) * 1000L);
                    }
                } else {
                    throw new CloudException(CloudException.BAD_REQUEST, 400, engine + " did not accept the request (HTTP " + s + ")", detail);
                }
            } catch (CloudException e) {
                throw e;
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                throw new CloudException(CloudException.UNREACHABLE, 503, "The request to " + engine + " was cancelled", "Press Play again.", e);
            } catch (IOException e) {
                last = new CloudException(CloudException.UNREACHABLE, 503, engine + " could not be reached: " + e.getClass().getSimpleName()
                        + (e.getMessage() == null ? "" : " - " + e.getMessage()), "Check the internet connection and any proxy/firewall, then try again.", e);
            }
            if (attempt < maxRetries) {
                try {
                    Thread.sleep(Math.min(wait, 15_000));
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                    throw last;
                }
            }
        }
        throw last;
    }

    private static String snippet(byte[] body) {
        if (body == null || body.length == 0) {
            return "";
        }
        String s = new String(body, StandardCharsets.UTF_8).replaceAll("\\s+", " ").strip();
        return s.length() > 200 ? s.substring(0, 200) + "..." : s;
    }
}
