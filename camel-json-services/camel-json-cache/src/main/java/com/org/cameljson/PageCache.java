/* Changes only for 'Translate JSON & speak', 'Translate all pages in background' buttons microservices */
package com.org.cameljson;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;

/** Least-recently-used memory cache: key (see Keys) -> translated page text. Memory only: a restart starts fresh, as the reader does. */
@Component
public class PageCache {
    private final int max;
    private final AtomicLong hits = new AtomicLong(), misses = new AtomicLong(), stores = new AtomicLong();
    private final LinkedHashMap<String, String> map;

    public PageCache(@Value("${cache.max-entries:6000}") int max) {
        this.max = Math.max(10, max);
        this.map = new LinkedHashMap<>(256, 0.75f, true) {
            @Override protected boolean removeEldestEntry(Map.Entry<String, String> e) { return size() > PageCache.this.max; }
        };
    }

    /** the keys found, with their translation (keys not found are simply absent) */
    public synchronized Map<String, String> lookup(Collection<String> keys) {
        Map<String, String> out = new LinkedHashMap<>();
        for (String k : keys) {
            String v = k == null ? null : map.get(k);
            if (v != null) { out.put(k, v); hits.incrementAndGet(); } else misses.incrementAndGet();
        }
        return out;
    }

    public synchronized int putAll(List<Map<String, String>> entries) {
        int n = 0;
        for (Map<String, String> e : entries) {
            String k = e.get("key"), v = e.get("translation");
            if (k == null || k.length() != 64 || v == null || v.isBlank()) continue;
            map.put(k, v); n++;
        }
        stores.addAndGet(n);
        return n;
    }

    public synchronized Map<String, Object> stats() {
        return Map.of("entries", map.size(), "maxEntries", max, "hits", hits.get(), "misses", misses.get(), "stored", stores.get());
    }
}
