/* V5.0.2 - NEW separate Camel microservice: the document page cache. */
package com.org.cameljson;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.regex.Pattern;
import java.util.stream.Stream;

/**
 * Pages of analysed documents on the LOCAL DISK (one small text file per page), so a PC with 8 GB of memory keeps nothing but a tiny index in memory.
 * The oldest document goes first when the folder passes its limit. Everything is deleted when the service starts and when it stops
 * (nothing a child read stays on the PC). A document is known only by its key - a fingerprint made by the page, never a file name or a path.
 */
public final class DocStore {
    static final Pattern KEY = Pattern.compile("^[A-Za-z0-9_-]{8,80}$");
    static final int MAX_PAGE_CHARS = 200_000, MAX_COUNT = 50;

    private static final class Doc {
        final TreeSet<Integer> have = new TreeSet<>();
        long bytes;
        String name = "";
    }

    private final Path dir;
    private final long maxBytes;
    private final Map<String, Doc> docs = new LinkedHashMap<>(16, 0.75f, true);   // access order: the least recently used document goes first
    private long total;
    private long hits, misses;

    public DocStore(Path dir, long maxBytes) {
        this.dir = dir;
        this.maxBytes = Math.max(1_000_000L, maxBytes);
    }

    /** a clean start: whatever an earlier run left behind is removed */
    public synchronized void clear() {
        docs.clear();
        total = 0;
        deleteTree(dir);
        try { Files.createDirectories(dir); } catch (IOException e) { throw new UncheckedIOException(e); }
    }

    public static boolean validKey(String k) { return k != null && KEY.matcher(k).matches(); }

    /** @return how many pages were written */
    public synchronized int put(String key, String name, Map<Integer, String> pages) {
        if (!validKey(key) || pages == null || pages.isEmpty()) return 0;
        Doc d = docs.computeIfAbsent(key, k -> new Doc());
        if (name != null && !name.isBlank()) d.name = name.length() > 120 ? name.substring(0, 120) : name;
        Path docDir = dir.resolve(key);
        int n = 0;
        try {
            Files.createDirectories(docDir);
            for (Map.Entry<Integer, String> e : pages.entrySet()) {
                int page = e.getKey() == null ? 0 : e.getKey();
                String text = e.getValue();
                if (page < 1 || page > 100_000 || text == null || text.isBlank()) continue;
                if (text.length() > MAX_PAGE_CHARS) text = text.substring(0, MAX_PAGE_CHARS);
                byte[] b = text.getBytes(StandardCharsets.UTF_8);
                Path f = docDir.resolve(page + ".txt");
                long old = Files.exists(f) ? Files.size(f) : 0;
                Files.write(f, b);
                d.have.add(page);
                d.bytes += b.length - old;
                total += b.length - old;
                n++;
            }
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        evict(key);
        return n;
    }

    /** the pages from..from+count-1 that are kept, in order */
    public synchronized List<Map<String, Object>> get(String key, int from, int count) {
        List<Map<String, Object>> out = new ArrayList<>();
        Doc d = validKey(key) ? docs.get(key) : null;                 // get() also marks the document as recently used
        if (d == null) { misses++; return out; }
        int to = from + Math.max(1, Math.min(MAX_COUNT, count));
        for (Integer p : d.have.subSet(Math.max(1, from), to)) {
            try {
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("page", p);
                m.put("text", Files.readString(dir.resolve(key).resolve(p + ".txt"), StandardCharsets.UTF_8));
                out.add(m);
            } catch (IOException e) {
                // a page file that has gone: skip it
            }
        }
        if (out.isEmpty()) misses++; else hits++;
        return out;
    }

    public synchronized Map<String, Object> info(String key) {
        Map<String, Object> m = new LinkedHashMap<>();
        Doc d = validKey(key) ? docs.get(key) : null;
        m.put("known", d != null);
        if (d != null) {
            m.put("pages", d.have.size());
            m.put("first", d.have.isEmpty() ? 0 : d.have.first());
            m.put("last", d.have.isEmpty() ? 0 : d.have.last());
            m.put("name", d.name);
        }
        return m;
    }

    public synchronized boolean forget(String key) {
        Doc d = validKey(key) ? docs.remove(key) : null;
        if (d == null) return false;
        total -= d.bytes;
        deleteTree(dir.resolve(key));
        return true;
    }

    public synchronized Map<String, Object> stats() {
        Map<String, Object> m = new LinkedHashMap<>();
        long pages = 0;
        for (Doc d : docs.values()) pages += d.have.size();
        m.put("documents", docs.size());
        m.put("pages", pages);
        m.put("diskMb", Math.round(total / 1048576.0 * 10) / 10.0);
        m.put("limitMb", maxBytes / 1048576);
        m.put("hits", hits);
        m.put("misses", misses);
        m.put("folder", dir.toString());
        return m;
    }

    private void evict(String keep) {
        Set<String> order = new LinkedHashSet<>(docs.keySet());
        Iterator<String> it = order.iterator();
        while (total > maxBytes && it.hasNext()) {
            String k = it.next();
            if (k.equals(keep)) continue;
            forget(k);
        }
    }

    private static void deleteTree(Path p) {
        if (!Files.exists(p)) return;
        try (Stream<Path> s = Files.walk(p)) {
            s.sorted(Comparator.reverseOrder()).forEach(f -> { try { Files.deleteIfExists(f); } catch (IOException ignored) { /* best effort */ } });
        } catch (IOException ignored) {
            // best effort
        }
    }
}
