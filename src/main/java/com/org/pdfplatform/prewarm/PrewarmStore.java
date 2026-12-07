package com.org.pdfplatform.prewarm;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HexFormat;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Properties;
import java.util.TreeMap;
import java.util.regex.Pattern;
import java.util.stream.Stream;

/**
 * V5.2.2 - NEW. The PERMANENT store of the start-up pre-translation (unlike the page cache, it is NOT emptied at start / stop, and it lives OUTSIDE
 * every release folder, so a new version folder keeps it).
 *
 * <pre>
 * &lt;root&gt;/last-document.pdf          the last file analysed (copy)       &lt;root&gt;/last-document.properties   its name + fingerprint
 * &lt;root&gt;/last-languages.txt         the languages chosen, newest first (at most 4)
 * &lt;root&gt;/pages/&lt;fp&gt;/&lt;lang&gt;/&lt;page&gt;.txt   one pre-translated page: first line = engine, the rest = text (only the newest {@link #KEEP_DOCS} files are kept)
 * </pre>
 * The fingerprint is the SAME the browser makes (js/trans-cache.js): SHA-256 of the first 256 KB, first 24 hex characters, "-", the file size.
 * No framework in this class: tested with a plain JDK.
 */
public class PrewarmStore {

    /** One stored page. */
    public record Page(String text, String engine) { }

    /** The last document analysed. */
    public record LastDoc(Path file, String fileName, String fp) { }

    static final int KEEP_DOCS = 5;
    static final int MAX_LANGS = 4;
    static final int FP_BYTES = 262_144;
    private static final Pattern FP = Pattern.compile("[A-Za-z0-9-]{8,80}");
    private static final Pattern LANG = Pattern.compile("[a-z]{2,4}");

    private final Path root;

    public PrewarmStore(Path root) {
        this.root = root.toAbsolutePath().normalize();
    }

    public Path root() {
        return root;
    }

    static boolean validFp(String fp) {
        return fp != null && FP.matcher(fp).matches();
    }

    static boolean validLang(String lang) {
        return lang != null && LANG.matcher(lang).matches();
    }

    /** The browser's fingerprint of a file (js/trans-cache.js). */
    public static String fingerprint(byte[] bytes) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            md.update(bytes, 0, Math.min(FP_BYTES, bytes.length));
            return HexFormat.of().formatHex(md.digest()).substring(0, 24) + "-" + bytes.length;
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    /** The fingerprint of a file on disk - reads only the first 256 KB (a 300 MB PDF costs nothing). */
    public static String fingerprint(Path file) throws IOException {
        try (InputStream in = Files.newInputStream(file)) {
            byte[] head = in.readNBytes(FP_BYTES);
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            md.update(head);
            return HexFormat.of().formatHex(md.digest()).substring(0, 24) + "-" + Files.size(file);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    // ---------------------------------------------------------------- last document

    public synchronized void rememberDocument(byte[] bytes, String fileName) throws IOException {
        Files.createDirectories(root);
        Path tmp = root.resolve("last-document.tmp");
        Files.write(tmp, bytes);
        Files.move(tmp, root.resolve("last-document.pdf"), StandardCopyOption.REPLACE_EXISTING);
        Properties p = new Properties();
        p.setProperty("fileName", fileName == null ? "document.pdf" : fileName.replaceAll("[\\r\\n]", " "));
        p.setProperty("fp", fingerprint(bytes));
        try (OutputStream out = Files.newOutputStream(root.resolve("last-document.properties"))) {
            p.store(out, "V5.2.2 - the last file analysed (used by the start-up pre-translation)");
        }
    }

    public synchronized Optional<LastDoc> lastDocument() {
        Path pdf = root.resolve("last-document.pdf"), meta = root.resolve("last-document.properties");
        if (!Files.isRegularFile(pdf) || !Files.isRegularFile(meta)) {
            return Optional.empty();
        }
        Properties p = new Properties();
        try (InputStream in = Files.newInputStream(meta)) {
            p.load(in);
        } catch (IOException e) {
            return Optional.empty();
        }
        String fp = p.getProperty("fp");
        return validFp(fp) ? Optional.of(new LastDoc(pdf, p.getProperty("fileName", "document.pdf"), fp)) : Optional.empty();
    }

    // ---------------------------------------------------------------- languages

    /** The chosen language goes to the front; duplicates removed; at most {@link #MAX_LANGS}. */
    public synchronized void rememberLanguage(String lang) {
        if (!validLang(lang)) {
            return;
        }
        LinkedHashSet<String> all = new LinkedHashSet<>();
        all.add(lang);
        all.addAll(languages());
        try {
            Files.createDirectories(root);
            Files.write(root.resolve("last-languages.txt"), all.stream().limit(MAX_LANGS).toList(), StandardCharsets.UTF_8);
        } catch (IOException e) {
            // a bonus only
        }
    }

    public synchronized List<String> languages() {
        Path f = root.resolve("last-languages.txt");
        if (!Files.isRegularFile(f)) {
            return List.of();
        }
        try (Stream<String> lines = Files.lines(f, StandardCharsets.UTF_8)) {
            return lines.map(String::strip).filter(PrewarmStore::validLang).distinct().limit(MAX_LANGS).toList();
        } catch (IOException | java.io.UncheckedIOException e) {
            return List.of();
        }
    }

    // ---------------------------------------------------------------- pages

    public boolean putPage(String fp, String lang, int page, Page value) {
        if (!validFp(fp) || !validLang(lang) || page < 0 || page > 100_000 || value == null || value.text() == null || value.text().isBlank()) {
            return false;
        }
        try {
            Path dir = root.resolve("pages").resolve(fp).resolve(lang);
            Files.createDirectories(dir);
            Path tmp = dir.resolve(page + ".tmp" + Thread.currentThread().threadId());
            String engine = value.engine() == null ? "" : value.engine().replaceAll("[\\r\\n]", " ").strip();
            Files.writeString(tmp, engine + "\n" + value.text(), StandardCharsets.UTF_8);
            Files.move(tmp, dir.resolve(page + ".txt"), StandardCopyOption.REPLACE_EXISTING);
            return true;
        } catch (IOException e) {
            return false;
        }
    }

    public boolean hasPage(String fp, String lang, int page) {
        return validFp(fp) && validLang(lang) && Files.isRegularFile(root.resolve("pages").resolve(fp).resolve(lang).resolve(page + ".txt"));
    }

    public Map<Integer, Page> pages(String fp, String lang) {
        Map<Integer, Page> out = new TreeMap<>();
        if (!validFp(fp) || !validLang(lang)) {
            return out;
        }
        Path dir = root.resolve("pages").resolve(fp).resolve(lang);
        if (!Files.isDirectory(dir)) {
            return out;
        }
        try (Stream<Path> files = Files.list(dir)) {
            files.filter(f -> f.getFileName().toString().matches("\\d+\\.txt")).forEach(f -> {
                try {
                    String s = Files.readString(f, StandardCharsets.UTF_8);
                    int nl = s.indexOf('\n');
                    String name = f.getFileName().toString();
                    if (nl >= 0 && nl + 1 < s.length()) {
                        out.put(Integer.parseInt(name.substring(0, name.length() - 4)), new Page(s.substring(nl + 1), s.substring(0, nl)));
                    }
                } catch (IOException | RuntimeException e) {
                    // a damaged page is simply translated again by the browser
                }
            });
        } catch (IOException e) {
            // unreadable = nothing pre-translated
        }
        return out;
    }

    /** Only the newest {@link #KEEP_DOCS} documents keep their pages (by folder date). Returns how many were removed. */
    public int prune() {
        Path pages = root.resolve("pages");
        if (!Files.isDirectory(pages)) {
            return 0;
        }
        List<Path> old;
        try (Stream<Path> s = Files.list(pages)) {
            old = s.filter(Files::isDirectory).sorted(Comparator.comparingLong(PrewarmStore::modified).reversed()).skip(KEEP_DOCS).toList();
        } catch (IOException e) {
            return 0;
        }
        List<Path> gone = new ArrayList<>();
        for (Path d : old) {
            try (Stream<Path> walk = Files.walk(d)) {
                walk.sorted(Comparator.reverseOrder()).forEach(p -> {
                    try {
                        Files.deleteIfExists(p);
                    } catch (IOException e) {
                        // left for the next prune
                    }
                });
                gone.add(d);
            } catch (IOException e) {
                // left for the next prune
            }
        }
        return gone.size();
    }

    /** Marks a document as just used (its folder date), so {@link #prune()} keeps it. */
    public void touch(String fp) {
        if (!validFp(fp)) {
            return;
        }
        try {
            Path d = root.resolve("pages").resolve(fp);
            Files.createDirectories(d);
            Files.setLastModifiedTime(d, java.nio.file.attribute.FileTime.fromMillis(System.currentTimeMillis()));
        } catch (IOException e) {
            // a bonus only
        }
    }

    private static long modified(Path p) {
        try {
            return Files.getLastModifiedTime(p).toMillis();
        } catch (IOException e) {
            return 0;
        }
    }
}
