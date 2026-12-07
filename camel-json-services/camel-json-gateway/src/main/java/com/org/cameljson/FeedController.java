/* Changes only for 'Translate JSON & speak', 'Translate all pages in background' buttons microservices */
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

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * POST   /api/v1/feed/jobs        {source, target, variant, button, pages:[{page, text}]}  (pages in the wanted order)  -> {jobId, total}
 * GET    /api/v1/feed/jobs/{id}?since=N   the pages settled since N (in the order they settled) -> {items:[{page, status, translation, engine}], next, done}
 * DELETE /api/v1/feed/jobs/{id}   stop (the language changed, the button was pressed again)
 * POST   /api/v1/feed/cache       {source, target, variant, items:[{text, translation}]}  pages the browser's Edge translator finished -> kept for next time
 * GET    /api/v1/feed/status      the three Camel JSON services
 */
@RestController
@RequestMapping("/api/v1/feed")
public class FeedController {
    static final int MAX_PAGES = 3000, MAX_CHARS = 40000;
    private final JobStore jobs;
    private final ProducerTemplate producer;
    private final Services services;

    public FeedController(JobStore jobs, ProducerTemplate producer, Services services) { this.jobs = jobs; this.producer = producer; this.services = services; }

    @PostMapping("/jobs")
    public ResponseEntity<Map<String, Object>> create(@RequestBody Map<String, Object> req) {
        String source = str(req.get("source")), target = str(req.get("target"));
        if (target.isEmpty() || !(req.get("pages") instanceof List<?> pages) || pages.isEmpty())
            return ResponseEntity.badRequest().body(Map.of("code", "BAD_REQUEST", "error", "target and pages are needed"));
        if (pages.size() > MAX_PAGES) return ResponseEntity.status(413).body(Map.of("code", "TOO_MANY_PAGES", "error", "at most " + MAX_PAGES + " pages per job"));
        FeedJob job = new FeedJob(source, target, str(req.get("variant")), str(req.get("button")));
        for (Object o : pages) {
            if (!(o instanceof Map<?, ?> m) || !(m.get("page") instanceof Number n)) continue;
            String text = str(m.get("text"));
            if (text.isBlank() || text.length() > MAX_CHARS) continue;
            job.add(n.intValue(), text);
        }
        if (job.items().isEmpty()) return ResponseEntity.badRequest().body(Map.of("code", "BAD_REQUEST", "error", "no page with text"));
        jobs.put(job);
        producer.sendBody("seda:feed-job", job);                          // Camel takes it from here; the answer goes back at once
        return ResponseEntity.ok(Map.of("jobId", job.id(), "total", job.items().size()));
    }

    @GetMapping("/jobs/{id}")
    public ResponseEntity<Map<String, Object>> poll(@PathVariable("id") String id, @RequestParam(name = "since", defaultValue = "0") int since) {
        FeedJob job = jobs.get(id);
        if (job == null) return ResponseEntity.status(404).body(Map.of("code", "JOB_NOT_FOUND", "error", "unknown or expired job"));
        List<Map<String, Object>> items = new ArrayList<>();
        for (FeedJob.Item it : job.settledFrom(since)) {
            Map<String, Object> x = new LinkedHashMap<>();
            x.put("page", it.page()); x.put("status", it.status()); x.put("engine", it.engine());
            if (!it.translation().isEmpty()) x.put("translation", it.translation());
            items.add(x);
        }
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("jobId", id); m.put("total", job.items().size()); m.put("settled", job.settledCount());
        m.put("next", since + items.size()); m.put("done", job.done()); m.put("cancelled", job.cancelled()); m.put("items", items);
        return ResponseEntity.ok(m);
    }

    @DeleteMapping("/jobs/{id}")
    public Map<String, Object> cancel(@PathVariable("id") String id) {
        FeedJob job = jobs.get(id);
        if (job != null) job.cancel();
        return Map.of("cancelled", job != null);
    }

    @PostMapping("/cache")
    public Map<String, Object> cache(@RequestBody Map<String, Object> req) {
        String source = str(req.get("source")), target = str(req.get("target")), variant = str(req.get("variant"));
        List<Map<String, String>> entries = new ArrayList<>();
        if (req.get("items") instanceof List<?> l) for (Object o : l) {
            if (!(o instanceof Map<?, ?> m)) continue;
            String text = str(m.get("text")), tr = str(m.get("translation"));
            if (text.isBlank() || tr.isBlank() || text.length() > MAX_CHARS) continue;
            entries.add(Map.of("key", Keys.of(variant, source, target, text), "translation", tr));
        }
        if (!entries.isEmpty()) producer.sendBody("seda:feed-store", entries);
        return Map.of("accepted", entries.size());
    }

    @GetMapping("/status")
    public Map<String, Object> status() {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("service", "camel-json-gateway");
        m.put("status", "UP");
        m.put("jobs", jobs.size());
        m.putAll(services.status());
        return m;
    }

    static String str(Object o) { return o == null ? "" : o.toString(); }
}
