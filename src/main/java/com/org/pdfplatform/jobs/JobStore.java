package com.org.pdfplatform.jobs;

import java.time.Duration;
import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/** In-memory results of the background jobs. Finished jobs are forgotten after the time-to-live; the store never grows past `maxJobs`. */
public final class JobStore {

    private final Map<String, JobRecord> jobs = new ConcurrentHashMap<>();
    private final int maxJobs;

    public JobStore(int maxJobs) {
        this.maxJobs = Math.max(10, maxJobs);
    }

    public JobRecord create(String id, String type, String fileName, Instant now) {
        JobRecord r = new JobRecord(id, type, fileName, now);
        jobs.put(id, r);
        return r;
    }

    public JobRecord get(String id) {
        return id == null ? null : jobs.get(id);
    }

    public int size() {
        return jobs.size();
    }

    /** Removes finished jobs older than the time-to-live, then the oldest finished ones if there are still too many. */
    public int purge(Instant now, Duration ttl) {
        int removed = 0;
        for (JobRecord r : List.copyOf(jobs.values())) {
            if (r.isFinished() && r.getFinishedAt() != null && Duration.between(r.getFinishedAt(), now).compareTo(ttl) > 0) {
                jobs.remove(r.getId());
                removed++;
            }
        }
        if (jobs.size() > maxJobs) {
            List<JobRecord> finished = jobs.values().stream().filter(JobRecord::isFinished).sorted(Comparator.comparing(JobRecord::getCreatedAt)).toList();
            for (JobRecord r : finished) {
                if (jobs.size() <= maxJobs) {
                    break;
                }
                jobs.remove(r.getId());
                removed++;
            }
        }
        return removed;
    }
}
