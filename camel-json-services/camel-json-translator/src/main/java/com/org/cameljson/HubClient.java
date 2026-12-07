/* Changes only for 'Translate JSON & speak', 'Translate all pages in background' buttons microservices */
package com.org.cameljson;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * The language hub (coastal-language-service, 8097). It is used ONLY when it reports an engine that is set up (a local Ollama model,
 * an Azure / Sarvam key ...). Without one the answer is "edge": the free Microsoft Edge translator in the browser translates the page,
 * exactly as before - nothing is faked and no paid engine is switched on.
 */
@Component
public class HubClient {
    private final JsonHttp http;
    private final String base;
    private final long timeoutMs, statusEveryMs;
    private volatile long statusAt;
    private volatile List<String> engines = List.of();
    private volatile String lastError = "";

    public HubClient(ObjectMapper mapper,
                     @Value("${hub.url:http://localhost:8097/api/v1/coastal}") String base,
                     @Value("${hub.timeout-ms:45000}") long timeoutMs,
                     @Value("${hub.status-every-ms:30000}") long statusEveryMs) {
        this.http = new JsonHttp(mapper);
        this.base = base.replaceAll("/+$", "");
        this.timeoutMs = timeoutMs;
        this.statusEveryMs = statusEveryMs;
    }

    /** engines of the hub that are set up (checked at most every 30 s); empty = translate in the browser */
    public List<String> engines() {
        long now = System.currentTimeMillis();
        if (now - statusAt > statusEveryMs) {
            statusAt = now;
            try {
                JsonNode s = http.get(base + "/status", 2500);
                List<String> on = new ArrayList<>();
                for (JsonNode e : s.path("engines")) if (e.path("configured").asBoolean(false)) on.add(e.path("id").asText());
                engines = List.copyOf(on); lastError = "";
            } catch (IOException e) {
                engines = List.of(); lastError = "language hub not reachable: " + e.getMessage();
            }
        }
        return engines;
    }

    public boolean usable() { return !engines().isEmpty(); }

    public String lastError() { return lastError; }

    /** {ok, translation, engine} or {ok:false, reason}; never throws */
    public Map<String, Object> translate(String text, String source, String target) {
        Map<String, Object> m = new LinkedHashMap<>();
        if (!usable()) { m.put("ok", false); m.put("reason", "edge"); return m; }
        try {
            JsonNode r = http.post(base + "/translate", Map.of("text", text == null ? "" : text, "source", source == null ? "" : source, "target", target == null ? "" : target), timeoutMs);
            String t = r.path("translation").asText("");
            if (t.isBlank()) { m.put("ok", false); m.put("reason", "empty"); return m; }
            m.put("ok", true); m.put("translation", t); m.put("engine", "hub-" + r.path("engine").asText("engine"));
        } catch (IOException e) {
            m.put("ok", false); m.put("reason", e.getMessage());
        }
        return m;
    }
}
