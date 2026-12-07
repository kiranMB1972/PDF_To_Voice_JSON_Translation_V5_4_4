package com.org.pdfplatform.pageahead;

import com.org.pdfplatform.activity.ActivityLogService;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;

/**
 * V5.4.3 - Page-Ahead microservice (see {@link PageAheadService}). Through Kong: {@code /page-ahead/...}.
 * <pre>
 * POST   /api/v1/page-ahead/page   {text, source, target, waitMs}      one page: done / joined / started; answers within waitMs (async - no servlet thread is held)
 * POST   /api/v1/page-ahead/warm   {source, target, texts:[...]}      the next pages + the previous page start in parallel; answers at once
 * GET    /api/v1/page-ahead/status                                    counters for Log check
 * DELETE /api/v1/page-ahead                                           forget everything (a new book / language test)
 * </pre>
 * Every answer is HTTP 200: "not translated here" ({ok:false, code}) is normal - the page's own Edge translator then does the page exactly as before.
 */
@RestController
@RequestMapping("/api/v1/page-ahead")
public class PageAheadController {

    private final PageAheadService service;
    private final ObjectProvider<ActivityLogService> activity;
    private volatile long lastAside = 0;                 // "stepped aside" goes to the log at most once a minute (no flood while offline)

    public PageAheadController(PageAheadService service, ObjectProvider<ActivityLogService> activity) {
        this.service = service;
        this.activity = activity;
    }

    @PostMapping("/page")
    public CompletableFuture<Map<String, Object>> page(@RequestBody Map<String, Object> req) {
        long wait = req.get("waitMs") instanceof Number n ? n.longValue() : 9000;
        String target = str(req.get("target"));
        return service.translate(str(req.get("text")), str(req.get("source")), target, wait).thenApply(r -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("ok", r.ok());
            if (r.ok()) {
                m.put("translation", r.translation());
                m.put("engine", r.engine());
                m.put("millis", r.millis());
            } else {
                m.put("code", r.code());
                m.put("message", r.message());
                if (PageAheadService.OFFLINE.equals(r.code()) && System.currentTimeMillis() - lastAside > 60_000) { lastAside = System.currentTimeMillis(); note("WARN", "Page-Ahead stepped aside (" + target + "): " + r.message()); }
            }
            return m;
        });
    }

    @PostMapping("/warm")
    public ResponseEntity<Map<String, Object>> warm(@RequestBody Map<String, Object> req) {
        List<String> texts = new ArrayList<>();
        if (req.get("texts") instanceof List<?> l) { l.forEach(x -> texts.add(str(x))); }
        int n = service.warm(texts, str(req.get("source")), str(req.get("target")));
        if (n > 0) { note("ACTION", "Page-Ahead started " + n + " page(s) ahead in " + str(req.get("target"))); }
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("started", n);
        return ResponseEntity.accepted().body(m);
    }

    @GetMapping("/status")
    public Map<String, Object> status() { return service.status(); }

    @DeleteMapping
    public Map<String, Object> clear() {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("removed", service.clear());
        return m;
    }

    private void note(String type, String text) {
        ActivityLogService a = activity.getIfAvailable();
        if (a == null) { return; }
        Map<String, Object> e = new LinkedHashMap<>();
        e.put("type", type);
        e.put("source", "page-ahead");
        e.put("text", text);
        a.write(List.of(e));
    }

    private static String str(Object o) { return o == null ? "" : String.valueOf(o); }
}
