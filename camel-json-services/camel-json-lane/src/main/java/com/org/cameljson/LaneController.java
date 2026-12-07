/* V5.0.2 - NEW separate Camel microservice: the long-job lane. */
package com.org.cameljson;

import org.apache.camel.ProducerTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;

@RestController
@RequestMapping("/api/v1/lane")
public class LaneController {
    private final ProducerTemplate producer;
    private final LaneStats stats;
    private final AtomicInteger queued = new AtomicInteger();   // jobs accepted and not yet picked up (approximate, for the status page)

    public LaneController(ProducerTemplate producer, LaneStats stats) { this.producer = producer; this.stats = stats; }

    /** {"jobId","type","fileName","path"} -> 202 when queued; 429 when the lane is full (the main application then uses its own queue) */
    @PostMapping("/submit")
    public ResponseEntity<Map<String, Object>> submit(@RequestBody Map<String, Object> req) {
        String id = str(req.get("jobId")), path = str(req.get("path"));
        if (id.isBlank() || path.isBlank()) return ResponseEntity.badRequest().body(Map.of("error", "jobId and path are required"));
        Map<String, Object> msg = new LinkedHashMap<>();
        msg.put("jobId", id); msg.put("type", str(req.get("type"))); msg.put("fileName", str(req.get("fileName"))); msg.put("path", path);
        try {
            queued.incrementAndGet();
            producer.sendBody(LaneRoutes.IN, msg);
        } catch (RuntimeException full) {                           // SEDA queue full (blockWhenFull=false)
            queued.decrementAndGet();
            stats.rejected();
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS).body(Map.of("error", "LANE_FULL"));
        }
        stats.accepted();
        return ResponseEntity.accepted().body(Map.of("jobId", id, "lane", "camel-json-lane"));
    }

    @GetMapping("/status")
    public Map<String, Object> status() {
        Map<String, Object> m = new LinkedHashMap<>(stats.snapshot(Math.max(0, queued.get() - (int) done())));
        m.put("service", "camel-json-lane");
        m.put("status", "UP");
        return m;
    }

    private long done() { return (Long) stats.snapshot(0).get("done") + (Long) stats.snapshot(0).get("failedJobs") + (Long) stats.snapshot(0).get("handedBackToMainApp") + (Long) stats.snapshot(0).get("lost") + stats.running(); }

    private static String str(Object o) { return o == null ? "" : o.toString(); }
}
