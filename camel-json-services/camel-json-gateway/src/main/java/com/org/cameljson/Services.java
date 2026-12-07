/* Changes only for 'Translate JSON & speak', 'Translate all pages in background' buttons microservices */
package com.org.cameljson;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** The two other Camel JSON services, seen from the gateway. A service that is not running never breaks a job: cache = "nothing found",
 *  translator = "the browser translates" (EDGE). */
@Component
public class Services {
    private final JsonHttp http;
    private final String cacheUrl, translatorUrl;
    private volatile long trAt;
    private volatile boolean trUsable;

    public Services(ObjectMapper mapper,
                    @Value("${services.cache-url:http://localhost:8101/api/v1/cache}") String cacheUrl,
                    @Value("${services.translator-url:http://localhost:8099/api/v1/translator}") String translatorUrl) {
        this.http = new JsonHttp(mapper);
        this.cacheUrl = cacheUrl.replaceAll("/+$", "");
        this.translatorUrl = translatorUrl.replaceAll("/+$", "");
    }

    public Map<String, String> lookup(List<String> keys) {
        Map<String, String> out = new LinkedHashMap<>();
        if (keys.isEmpty()) return out;
        try {
            JsonNode hits = http.post(cacheUrl + "/lookup", Map.of("keys", keys), 3000).path("hits");
            for (Iterator<Map.Entry<String, JsonNode>> it = hits.fields(); it.hasNext(); ) { Map.Entry<String, JsonNode> e = it.next(); out.put(e.getKey(), e.getValue().asText()); }
        } catch (IOException e) { /* the cache is not running: nothing found */ }
        return out;
    }

    public void store(List<Map<String, String>> entries) {
        if (entries.isEmpty()) return;
        try { http.post(cacheUrl + "/store", Map.of("entries", entries), 3000); } catch (IOException e) { /* the cache is not running: nothing kept */ }
    }

    /** true when the translator reports a language-hub engine (checked at most every 15 s) */
    public boolean translatorUsable() {
        long now = System.currentTimeMillis();
        if (now - trAt > 15000) {
            trAt = now;
            try { trUsable = http.get(translatorUrl + "/status", 2500).path("hubUsable").asBoolean(false); } catch (IOException e) { trUsable = false; }
        }
        return trUsable;
    }

    /** {ok, translation, engine} | {ok:false} */
    public JsonNode translate(String text, String source, String target) {
        try { return http.post(translatorUrl + "/page", Map.of("text", text, "source", source, "target", target), 70000); }
        catch (IOException e) { return http.mapper().createObjectNode().put("ok", false).put("reason", e.getMessage()); }
    }

    public Map<String, Object> status() {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("cache", probe(cacheUrl + "/status"));
        m.put("translator", probe(translatorUrl + "/status"));
        return m;
    }

    private Object probe(String url) {
        try { return http.mapper().convertValue(http.get(url, 2000), Map.class); }
        catch (IOException | IllegalArgumentException e) { return Map.of("status", "DOWN", "detail", String.valueOf(e.getMessage())); }
    }

    static List<String> keys(FeedJob j) { List<String> k = new ArrayList<>(); for (FeedJob.Item it : j.items()) k.add(it.key()); return k; }
}
