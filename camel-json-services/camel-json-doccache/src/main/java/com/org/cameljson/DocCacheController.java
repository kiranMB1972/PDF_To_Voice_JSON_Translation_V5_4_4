/* V5.0.2 - NEW separate Camel microservice: the document page cache. */
package com.org.cameljson;

import org.apache.camel.ProducerTemplate;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.TreeMap;

@RestController
@RequestMapping("/api/v1/doc")
public class DocCacheController {
    private final DocStore store;
    private final ProducerTemplate producer;

    public DocCacheController(DocStore store, ProducerTemplate producer) { this.store = store; this.producer = producer; }

    /** {"key": "...", "name": "...", "pages": [{"page": 1, "text": "..."}]} - queued (Camel SEDA) and answered at once; at most 200 pages a call */
    @PostMapping("/pages")
    public ResponseEntity<Map<String, Object>> put(@RequestBody Map<String, Object> req) {
        String key = req.get("key") == null ? "" : req.get("key").toString();
        if (!DocStore.validKey(key)) return ResponseEntity.badRequest().body(Map.of("error", "key must be 8-80 letters, digits, - or _"));
        Map<Integer, String> pages = new TreeMap<>();
        if (req.get("pages") instanceof Iterable<?> it) {
            for (Object o : it) {
                if (pages.size() >= 200) break;
                if (o instanceof Map<?, ?> m && m.get("page") instanceof Number n && m.get("text") != null) pages.put(n.intValue(), m.get("text").toString());
            }
        }
        if (pages.isEmpty()) return ResponseEntity.ok(Map.of("accepted", 0));
        Map<String, Object> msg = new LinkedHashMap<>();
        msg.put("key", key); msg.put("name", req.get("name") == null ? "" : req.get("name").toString()); msg.put("pages", pages);
        try {
            producer.sendBody(DocRoutes.STORE, msg);
        } catch (RuntimeException full) {
            return ResponseEntity.status(429).body(Map.of("error", "DOC_CACHE_BUSY"));
        }
        return ResponseEntity.ok(Map.of("accepted", pages.size()));
    }

    @GetMapping("/pages")
    public Map<String, Object> get(@RequestParam("key") String key, @RequestParam(name = "from", defaultValue = "1") int from, @RequestParam(name = "count", defaultValue = "3") int count) {
        return Map.of("pages", store.get(key, from, count));
    }

    @GetMapping("/info")
    public Map<String, Object> info(@RequestParam("key") String key) { return store.info(key); }

    @DeleteMapping("/{key}")
    public Map<String, Object> forget(@PathVariable("key") String key) { return Map.of("removed", store.forget(key)); }

    @GetMapping("/status")
    public Map<String, Object> status() {
        Map<String, Object> m = new LinkedHashMap<>(store.stats());
        m.put("service", "camel-json-doccache");
        m.put("status", "UP");
        return m;
    }
}
