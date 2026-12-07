/* V5.0.2 - NEW (package lane): the main application's side of the Camel long-job lane microservice (camel-json-services/camel-json-lane, port 8102). */
package com.org.pdfplatform.lane;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.org.pdfplatform.jobs.JobMessage;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;

/** Hands a job message (ids and a path - never the PDF) to the lane. Short timeouts: when the lane is not running the caller carries on at once and does not ask again for a minute. */
public class LaneClient {
    private static final long DOWN_MS = 60_000;
    private final HttpClient http = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).connectTimeout(Duration.ofMillis(500)).build();
    private final ObjectMapper mapper = new ObjectMapper();
    private final String base;
    private volatile long downUntil;

    public LaneClient(String base) { this.base = base.replaceAll("/+$", ""); }

    public boolean available() { return System.currentTimeMillis() >= downUntil; }

    public void markDown() { downUntil = System.currentTimeMillis() + DOWN_MS; }

    /** @throws IOException lane off, full (429) or any other answer than 2xx - the caller then uses its own queue */
    public void submit(JobMessage m) throws IOException {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("jobId", m.jobId()); body.put("type", m.type()); body.put("fileName", m.fileName()); body.put("path", m.path());
        try {
            HttpRequest req = HttpRequest.newBuilder(URI.create(base + "/submit")).timeout(Duration.ofSeconds(2))
                    .header("Content-Type", "application/json; charset=utf-8")
                    .POST(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(body), StandardCharsets.UTF_8)).build();
            HttpResponse<Void> r = http.send(req, HttpResponse.BodyHandlers.discarding());
            if (r.statusCode() / 100 != 2) throw new IOException("lane answered HTTP " + r.statusCode());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IOException("interrupted", e);
        } catch (IllegalArgumentException e) {
            throw new IOException(e.getMessage(), e);
        }
    }
}
