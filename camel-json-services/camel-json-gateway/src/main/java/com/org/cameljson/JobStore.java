/* Changes only for 'Translate JSON & speak', 'Translate all pages in background' buttons microservices */
package com.org.cameljson;

import org.springframework.stereotype.Component;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/** Jobs live 30 minutes (a press of the button is a short affair); older ones are dropped whenever a new one arrives. */
@Component
public class JobStore {
    static final long KEEP_MS = 30 * 60 * 1000L;
    private final Map<String, FeedJob> jobs = new ConcurrentHashMap<>();

    public FeedJob put(FeedJob j) {
        long now = System.currentTimeMillis();
        jobs.values().removeIf(x -> now - x.createdAt() > KEEP_MS);
        jobs.put(j.id(), j);
        return j;
    }

    public FeedJob get(String id) { return id == null ? null : jobs.get(id); }
    public int size() { return jobs.size(); }
}
