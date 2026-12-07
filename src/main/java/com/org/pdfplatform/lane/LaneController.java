/* V5.0.2 - NEW (package lane): the main application's side of the Camel long-job lane microservice (camel-json-services/camel-json-lane, port 8102). */
package com.org.pdfplatform.lane;

import com.org.pdfplatform.jobs.JobMessage;
import com.org.pdfplatform.jobs.JobRecord;
import com.org.pdfplatform.jobs.JobService;
import com.org.pdfplatform.jobs.LocalJobQueue;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.core.env.Environment;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.nio.file.Path;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * The lane calls these two (and only these): /run = "run this job now and answer when it has finished", /fallback = "I cannot run it - take it back".
 * Loopback only (the lane runs on this PC), the job must exist, and its file must lie inside the jobs temp folder - so nothing else on the network or the PC can use them
 * to read or delete a file. The real work (reading the PDF) is still done by this application's JobService; the lane only decides when.
 */
@RestController
@RequestMapping("/api/v1/lane")
public class LaneController {
    private final JobService jobs;
    private final LocalJobQueue local;
    private final Environment env;

    public LaneController(JobService jobs, LocalJobQueue local, Environment env) { this.jobs = jobs; this.local = local; this.env = env; }

    @PostMapping("/run")
    public ResponseEntity<Map<String, Object>> run(@RequestBody JobMessage msg, HttpServletRequest req) {
        ResponseEntity<Map<String, Object>> bad = check(msg, req);
        if (bad != null) return bad;
        jobs.process(msg);                                                  // blocks until the job is DONE or FAILED; never throws
        JobRecord r = jobs.get(msg.jobId());
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("jobId", msg.jobId());
        m.put("status", r == null ? "UNKNOWN" : r.getStatus().name());
        return ResponseEntity.ok(m);
    }

    @PostMapping("/fallback")
    public ResponseEntity<Map<String, Object>> fallback(@RequestBody JobMessage msg, HttpServletRequest req) {
        ResponseEntity<Map<String, Object>> bad = check(msg, req);
        if (bad != null) return bad;
        local.publish(msg);                                                 // the usual in-process queue, exactly as before the lane existed
        return ResponseEntity.ok(Map.of("jobId", msg.jobId(), "queue", "local"));
    }

    @GetMapping("/info")
    public Map<String, Object> info() {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("enabled", env.getProperty("camel-lane.enabled", Boolean.class, true));
        m.put("minMb", env.getProperty("camel-lane.min-mb", Long.class, 20L));
        m.put("url", env.getProperty("camel-lane.url", "http://localhost:8102/api/v1/lane"));
        return m;
    }

    private ResponseEntity<Map<String, Object>> check(JobMessage msg, HttpServletRequest req) {
        String ip = req.getRemoteAddr();
        boolean loopback = "127.0.0.1".equals(ip) || "::1".equals(ip) || "0:0:0:0:0:0:0:1".equals(ip);
        if (!loopback) return ResponseEntity.status(403).body(Map.of("error", "LANE_LOCAL_ONLY"));
        if (msg == null || msg.jobId() == null || msg.path() == null || jobs.get(msg.jobId()) == null) return ResponseEntity.status(404).body(Map.of("error", "UNKNOWN_JOB"));
        Path p = Path.of(msg.path()).toAbsolutePath().normalize();
        if (!p.startsWith(LaneWiring.jobsDir().toAbsolutePath().normalize())) return ResponseEntity.status(403).body(Map.of("error", "PATH_NOT_ALLOWED"));
        return null;
    }
}
