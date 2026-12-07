package com.org.pdfplatform.pageimage;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Comparator;
import java.util.List;
import java.util.stream.Stream;

/**
 * V4.4.4.4.2 - keeps the uploaded PDF FILES (on the hard drive, not in memory) so the "Original - page N" panel can show each page
 * exactly as it is in the PDF - text, screenshots, pictures with text and old-font pages alike - without converting anything.
 * Only the newest {@link #keep} files are kept; everything is deleted when the application starts (a fresh start every time).
 * No framework in this class: tested with a plain JDK.
 */
public class PdfPageStore {

    private final Path dir;
    private final int keep;

    public PdfPageStore(Path dir, int keep) {
        this.dir = dir;
        this.keep = Math.max(1, keep);
    }

    static boolean safeId(String id) {
        return id != null && id.matches("[A-Za-z0-9-]{8,64}");
    }

    public synchronized void put(String id, byte[] pdf) {
        if (!safeId(id) || pdf == null || pdf.length < 5) {
            return;
        }
        try {
            Files.createDirectories(dir);
            Files.write(dir.resolve(id + ".pdf"), pdf);
            List<Path> all;
            try (Stream<Path> s = Files.list(dir)) {
                all = s.filter(p -> p.toString().endsWith(".pdf"))
                        .sorted(Comparator.comparingLong(PdfPageStore::modified).reversed()).toList();
            }
            for (int i = keep; i < all.size(); i++) {
                Files.deleteIfExists(all.get(i));
            }
        } catch (IOException e) {
            // the picture view is a bonus: the text view still works
        }
    }

    /** The PDF of that document, or null (not a PDF, too old, or the application was restarted). */
    public byte[] get(String id) {
        if (!safeId(id)) {
            return null;
        }
        try {
            Path p = dir.resolve(id + ".pdf");
            return Files.exists(p) ? Files.readAllBytes(p) : null;
        } catch (IOException e) {
            return null;
        }
    }

    public synchronized int clear() {
        int n = 0;
        if (!Files.isDirectory(dir)) {
            return 0;
        }
        try (Stream<Path> s = Files.list(dir)) {
            for (Path p : s.toList()) {
                if (Files.deleteIfExists(p)) {
                    n++;
                }
            }
        } catch (IOException e) {
            // nothing to clear
        }
        return n;
    }

    private static long modified(Path p) {
        try {
            return Files.getLastModifiedTime(p).toMillis();
        } catch (IOException e) {
            return 0;
        }
    }
}
