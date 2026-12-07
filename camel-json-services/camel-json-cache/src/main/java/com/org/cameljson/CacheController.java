/* Changes only for 'Translate JSON & speak', 'Translate all pages in background' buttons microservices */
package com.org.cameljson;

import org.apache.camel.ProducerTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/cache")
public class CacheController {
    private final PageCache cache;
    private final ProducerTemplate producer;

    public CacheController(PageCache cache, ProducerTemplate producer) { this.cache = cache; this.producer = producer; }

    /** {"keys": ["..."]} -> {"hits": {"key": "translation"}} */
    @PostMapping("/lookup")
    public Map<String, Object> lookup(@RequestBody Map<String, Object> req) {
        List<String> keys = new ArrayList<>();
        if (req.get("keys") instanceof List<?> l) for (Object o : l) if (o != null) keys.add(o.toString());
        return Map.of("hits", cache.lookup(keys));
    }

    /** {"entries": [{"key": "...", "translation": "..."}]} - queued (Camel SEDA), answered at once */
    @PostMapping("/store")
    public Map<String, Object> store(@RequestBody Map<String, Object> req) {
        List<Map<String, String>> entries = new ArrayList<>();
        if (req.get("entries") instanceof List<?> l) for (Object o : l) {
            if (o instanceof Map<?, ?> m && m.get("key") != null && m.get("translation") != null) {
                Map<String, String> e = new LinkedHashMap<>();
                e.put("key", m.get("key").toString()); e.put("translation", m.get("translation").toString());
                entries.add(e);
            }
        }
        if (!entries.isEmpty()) producer.sendBody("seda:cache-store", entries);
        return Map.of("accepted", entries.size());
    }

    @GetMapping("/status")
    public Map<String, Object> status() {
        Map<String, Object> m = new LinkedHashMap<>(cache.stats());
        m.put("service", "camel-json-cache");
        m.put("status", "UP");
        return m;
    }
}
