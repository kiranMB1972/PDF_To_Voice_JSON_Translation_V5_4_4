/* Changes only for 'Translate JSON & speak', 'Translate all pages in background' buttons microservices */
package com.org.cameljson;

import org.apache.camel.ProducerTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;

@RestController
@RequestMapping("/api/v1/translator")
public class TranslatorController {
    private final ProducerTemplate producer;
    private final HubClient hub;

    public TranslatorController(ProducerTemplate producer, HubClient hub) { this.producer = producer; this.hub = hub; }

    /** {"text","source","target"} -> {ok, translation, engine} | {ok:false, reason}. Asynchronous: the web thread is free while Camel works. */
    @PostMapping("/page")
    @SuppressWarnings("unchecked")
    public CompletableFuture<Map<String, Object>> page(@RequestBody Map<String, Object> req) {
        if (!hub.usable()) return CompletableFuture.completedFuture(Map.of("ok", false, "reason", "edge"));
        return producer.asyncRequestBody("seda:translate-page?timeout=60000", req)
                .orTimeout(65, TimeUnit.SECONDS)
                .thenApply(o -> (Map<String, Object>) o)
                .exceptionally(e -> Map.of("ok", false, "reason", String.valueOf(e.getMessage())));
    }

    @GetMapping("/status")
    public Map<String, Object> status() {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("service", "camel-json-translator");
        m.put("status", "UP");
        m.put("hubEngines", hub.engines());
        m.put("hubUsable", hub.usable());
        m.put("note", hub.usable() ? "pages are translated here through the language hub" : "no hub engine is set up - the free Microsoft Edge translator in the browser translates the pages");
        if (!hub.lastError().isEmpty()) m.put("hubError", hub.lastError());
        return m;
    }
}
