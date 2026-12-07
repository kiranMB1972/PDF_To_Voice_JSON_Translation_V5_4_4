/* V5.0.2 - NEW (package lane): the main application's side of the Camel long-job lane microservice (camel-json-services/camel-json-lane, port 8102). */
package com.org.pdfplatform.lane;

import com.org.pdfplatform.jobs.JobQueue;
import org.springframework.core.env.Environment;

/** The one place that decides whether the lane is put in front of the job queue. JobsConfig calls wrap(); with camel-lane.enabled=false it returns the queue unchanged. */
public final class LaneWiring {
    private LaneWiring() { }

    public static JobQueue wrap(JobQueue previous, JobQueue local, Environment env) {
        if (!env.getProperty("camel-lane.enabled", Boolean.class, true)) return previous;
        String url = env.getProperty("camel-lane.url", "http://localhost:8102/api/v1/lane");
        long minMb = Math.max(1, env.getProperty("camel-lane.min-mb", Long.class, 20L));
        return new LaneJobQueue(previous, local, new LaneClient(url), minMb * 1048576L);
    }

    /** the temp folder the job files live in (JobsConfig uses the same path) - the only place the lane may ask the application to read from */
    public static java.nio.file.Path jobsDir() {
        return java.nio.file.Path.of(System.getProperty("java.io.tmpdir"), "pdf-voice-jobs");
    }
}
