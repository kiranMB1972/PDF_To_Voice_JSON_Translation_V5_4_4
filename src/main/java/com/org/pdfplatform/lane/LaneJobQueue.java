/* V5.0.2 - NEW (package lane): the main application's side of the Camel long-job lane microservice (camel-json-services/camel-json-lane, port 8102). */
package com.org.pdfplatform.lane;

import com.org.pdfplatform.jobs.JobMessage;
import com.org.pdfplatform.jobs.JobQueue;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

/**
 * Wraps the queue the jobs went to until now (RabbitMQ, or - when it is off - the in-process queue). A BIG PDF (at least {@code minBytes}) goes to the Camel lane when the lane
 * answers; EVERYTHING ELSE, and a big PDF when the lane is off or full, goes exactly where it always went. So with the lane not running nothing changes, and a normal document
 * never touches it (the first pages of a normal PDF appear as fast as before).
 */
public class LaneJobQueue implements JobQueue {
    private final JobQueue previous;          // RabbitMQ queue, or null when RabbitMQ is off
    private final JobQueue local;             // the in-process queue
    private final LaneClient lane;
    private final long minBytes;
    private final ThreadLocal<String> used = ThreadLocal.withInitial(() -> "local");   // JobService asks name() right after publish() on the same thread

    public LaneJobQueue(JobQueue previous, JobQueue local, LaneClient lane, long minBytes) {
        this.previous = previous;
        this.local = local;
        this.lane = lane;
        this.minBytes = minBytes;
    }

    @Override
    public String name() { return used.get(); }

    @Override
    public void publish(JobMessage message) throws Exception {
        if (lane.available() && size(message) >= minBytes) {
            try {
                lane.submit(message);
                used.set("camel-lane");
                return;
            } catch (IOException laneOffOrFull) {
                lane.markDown();                                        // use the usual queue; ask the lane again in a minute
            }
        }
        if (previous != null) {
            used.set(previous.name());
            previous.publish(message);                                  // may throw: JobService then uses the in-process queue, as before
        } else {
            used.set(local.name());
            local.publish(message);
        }
    }

    private static long size(JobMessage m) {
        try { return Files.size(Path.of(m.path())); } catch (Exception e) { return 0; }
    }
}
