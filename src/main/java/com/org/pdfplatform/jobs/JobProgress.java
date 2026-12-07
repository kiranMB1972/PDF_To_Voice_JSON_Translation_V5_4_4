package com.org.pdfplatform.jobs;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Growing result of a long background job (pages translated so far). The page polls with ?since=N and receives only the items it has not
 * seen yet, so a 1,000-page document is never sent again and again.
 */
public final class JobProgress {

    private final int total;
    private final AtomicInteger failed = new AtomicInteger();
    private final List<Map<String, Object>> items = new CopyOnWriteArrayList<>();

    public JobProgress(int total) {
        this.total = total;
    }

    public void add(Map<String, Object> item, boolean ok) {
        if (!ok) {
            failed.incrementAndGet();
        }
        items.add(item);
    }

    public int done() { return items.size(); }

    public Map<String, Object> slice(int since) {
        int from = Math.max(0, Math.min(since, items.size()));
        List<Map<String, Object>> part = new ArrayList<>(items.subList(from, items.size()));
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("done", items.size());
        m.put("total", total);
        m.put("failed", failed.get());
        m.put("next", from + part.size());
        m.put("items", part);
        return m;
    }
}
