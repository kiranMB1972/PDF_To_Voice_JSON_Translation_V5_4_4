/* V5.0.2 - NEW separate Camel microservice: the long-job lane. */
package com.org.cameljson;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;

/** Counters shown at GET /api/v1/lane/status (nothing is stored on disk). */
public final class LaneStats {
    private final AtomicLong accepted = new AtomicLong(), rejected = new AtomicLong(), done = new AtomicLong(), jobFailed = new AtomicLong(), handedBack = new AtomicLong(), lost = new AtomicLong();
    private final AtomicInteger running = new AtomicInteger();
    private volatile String lastError = "";

    public void accepted() { accepted.incrementAndGet(); }
    public void rejected() { rejected.incrementAndGet(); }
    public void start() { running.incrementAndGet(); }
    public void end() { running.decrementAndGet(); }
    /** the main application ran the job and recorded the outcome: DONE, or FAILED (a bad PDF - never retried) */
    public void finished(String status) { if ("FAILED".equals(status)) jobFailed.incrementAndGet(); else done.incrementAndGet(); }
    public void handedBack() { handedBack.incrementAndGet(); }
    public void lost(String why) { lost.incrementAndGet(); lastError = why == null ? "" : why; }
    public void error(String why) { lastError = why == null ? "" : why; }
    public int running() { return running.get(); }

    public Map<String, Object> snapshot(int queued) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("accepted", accepted.get());
        m.put("rejected", rejected.get());
        m.put("queued", queued);
        m.put("running", running.get());
        m.put("done", done.get());
        m.put("failedJobs", jobFailed.get());
        m.put("handedBackToMainApp", handedBack.get());
        m.put("lost", lost.get());
        m.put("lastError", lastError);
        return m;
    }
}
