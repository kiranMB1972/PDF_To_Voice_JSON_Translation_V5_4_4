package com.org.pdfplatform.pagecache;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.TreeMap;
import java.util.concurrent.atomic.AtomicLong;
import java.util.regex.Pattern;
import java.util.stream.Stream;

/**
 * V4.4.4.3 update - translated pages kept on the hard drive of the PC that runs the application, so a page chosen at random
 * (forward or back) is shown at once instead of being translated again.
 *
 * <p>Layout: {@code <folder>/<bucket>/<page>.txt}. A bucket is one document in one language / accent / mode (the page builds the
 * name from the fingerprint of the uploaded file). The first line of a file holds {@code same|engine}, the rest is the text.
 * The folder is TEMPORARY: it is emptied when the application starts and when it stops (and by Stop_Application.bat).
 *
 * <p>No framework in this class: it is used by {@link PageCacheController} and tested with a plain JDK.
 */
public class PageCacheStore {

    /** One cached page. */
    public record Page(String text, boolean same, String engine) { }

    private static final Pattern BUCKET = Pattern.compile("[A-Za-z0-9._-]{1,160}");
    static final int MAX_PAGE_NO = 100_000;

    private final Path folder;
    private final long maxBytes;
    private final int maxTextChars;
    private final AtomicLong bytes = new AtomicLong();

    public PageCacheStore(Path folder, long maxBytes, int maxTextChars) {
        this.folder = folder.toAbsolutePath().normalize();
        this.maxBytes = maxBytes;
        this.maxTextChars = maxTextChars;
    }

    public Path folder() {
        return folder;
    }

    /** Letters, digits, dot, dash, underscore only, and never a name made of dots - nothing that can leave the folder. */
    static boolean validBucket(String bucket) {
        return bucket != null && BUCKET.matcher(bucket).matches() && !bucket.chars().allMatch(c -> c == '.');
    }

    /** Stores one page. Returns false (and stores nothing) when the name, the page number or the text is not acceptable or the cache is full. */
    public boolean put(String bucket, int page, Page value) {
        if (!validBucket(bucket) || page < 0 || page > MAX_PAGE_NO || value == null || value.text() == null
                || value.text().isBlank() || value.text().length() > maxTextChars) {
            return false;
        }
        String engine = value.engine() == null ? "" : value.engine().replaceAll("[\\r\\n|]", " ").strip();
        if (engine.length() > 80) {
            engine = engine.substring(0, 80);
        }
        byte[] data = ((value.same() ? "1" : "0") + "|" + engine + "\n" + value.text()).getBytes(StandardCharsets.UTF_8);
        try {
            Path dir = folder.resolve(bucket);
            Path file = dir.resolve(page + ".txt");
            long old = Files.isRegularFile(file) ? Files.size(file) : 0;
            if (bytes.get() - old + data.length > maxBytes) {
                return false;                                   // full: the page is simply translated again next time
            }
            Files.createDirectories(dir);
            Path tmp = dir.resolve(page + ".tmp" + Thread.currentThread().threadId());
            Files.write(tmp, data);
            Files.move(tmp, file, StandardCopyOption.REPLACE_EXISTING);     // a reader never sees a half-written page
            bytes.addAndGet(data.length - old);
            return true;
        } catch (IOException e) {
            return false;                                       // the cache is a bonus: never an error for the reader
        }
    }

    /** Every cached page of one bucket, by page number. Empty when there is none. */
    public Map<Integer, Page> all(String bucket) {
        Map<Integer, Page> out = new TreeMap<>();
        if (!validBucket(bucket)) {
            return out;
        }
        Path dir = folder.resolve(bucket);
        if (!Files.isDirectory(dir)) {
            return out;
        }
        try (Stream<Path> files = Files.list(dir)) {
            files.filter(f -> f.getFileName().toString().endsWith(".txt")).forEach(f -> {
                try {
                    String name = f.getFileName().toString();
                    int page = Integer.parseInt(name.substring(0, name.length() - 4));
                    String s = Files.readString(f, StandardCharsets.UTF_8);
                    int nl = s.indexOf('\n');
                    if (nl < 2) {
                        return;
                    }
                    String head = s.substring(0, nl);
                    out.put(page, new Page(s.substring(nl + 1), head.charAt(0) == '1', head.substring(2)));
                } catch (IOException | RuntimeException e) {
                    // a damaged file is skipped: that page is translated again
                }
            });
        } catch (IOException e) {
            // unreadable folder = empty cache
        }
        return out;
    }

    /** Empties the whole cache (start, stop, and on request). Returns how many pages were removed. */
    public synchronized int clear() {
        int[] removed = {0};
        if (Files.isDirectory(folder)) {
            try (Stream<Path> walk = Files.walk(folder)) {
                walk.sorted(Comparator.reverseOrder()).filter(p -> !p.equals(folder)).forEach(p -> {
                    try {
                        if (Files.isRegularFile(p) && p.getFileName().toString().endsWith(".txt")) {
                            removed[0]++;
                        }
                        Files.deleteIfExists(p);
                    } catch (IOException e) {
                        // in use: left for the next clean-up
                    }
                });
            } catch (IOException | UncheckedIOException e) {
                // nothing to clear
            }
        }
        bytes.set(0);
        return removed[0];
    }

    public Map<String, Object> status() {
        Map<String, Object> m = new LinkedHashMap<>();
        long buckets = 0;
        long pages = 0;
        if (Files.isDirectory(folder)) {
            try (Stream<Path> walk = Files.walk(folder, 2)) {
                for (Path p : (Iterable<Path>) walk::iterator) {
                    if (p.equals(folder)) {
                        continue;
                    }
                    if (Files.isDirectory(p)) {
                        buckets++;
                    } else if (p.getFileName().toString().endsWith(".txt")) {
                        pages++;
                    }
                }
            } catch (IOException | UncheckedIOException e) {
                // counted as empty
            }
        }
        m.put("folder", folder.toString());
        m.put("documents", buckets);
        m.put("pages", pages);
        m.put("bytes", bytes.get());
        m.put("maxBytes", maxBytes);
        m.put("clearedOnStop", true);
        return m;
    }
}
