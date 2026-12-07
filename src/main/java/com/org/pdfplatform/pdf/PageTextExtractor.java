package com.org.pdfplatform.pdf;

import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;

import java.io.IOException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

/**
 * V4.4.4.5 - reads the raw text of every page IN PARALLEL (the old loop read 104 pages one after another on one thread - "PDF reading is slow").
 * PDFBox documents are not thread-safe, so every worker opens its OWN copy of the PDF from the same bytes and reads its own range of pages
 * (e.g. 4 workers on a 104-page book: 1-26, 27-52, 53-78, 79-104). The pages come back in page order, exactly as the old loop gave them.
 * Small PDFs (under {@link #PARALLEL_FROM_PAGES} pages) are read on the calling thread as before. Any problem in a worker = that range is
 * read again on the calling thread, so the result never depends on the parallel path working.
 */
public final class PageTextExtractor {

    /** Below this many pages the parallel set-up costs more than it saves. */
    static final int PARALLEL_FROM_PAGES = 12;
    /** Large files are opened at most twice at the same time (memory of school-lab PCs). */
    static final long BIG_FILE_BYTES = 60L * 1024 * 1024;

    private PageTextExtractor() { }

    /** How many workers for this PDF on this PC. */
    static int workers(int pages, long bytes, int cpus) {
        if (pages < PARALLEL_FROM_PAGES) {
            return 1;
        }
        int w = Math.min(Math.min(4, Math.max(1, cpus)), Math.max(1, pages / 8));
        return bytes > BIG_FILE_BYTES ? Math.min(w, 2) : w;
    }

    /** [from, to] page ranges (1-based, inclusive) that split 1..total into n nearly equal parts. */
    static int[][] ranges(int total, int n) {
        int[][] out = new int[n][2];
        int base = total / n, extra = total % n, start = 1;
        for (int k = 0; k < n; k++) {
            int len = base + (k < extra ? 1 : 0);
            out[k][0] = start;
            out[k][1] = start + len - 1;
            start += len;
        }
        return out;
    }

    /** The normalised, stripped raw text of pages 1..total; {@code doc} is the already opened document (used by the first range). */
    public static List<String> extract(byte[] pdfBytes, PDDocument doc, int total) throws IOException {
        return extract(pdfBytes, doc, total, null);
    }

    /**
     * V5.3.3.1 - the same reading; {@code hintsOut} (may be null) receives one {@link LegacyFontStripper.PageHint} per page, in page order: what the FONTS of the page
     * said (old-font junk? which OCR language?). Pages in Nudi / Baraha (Kannada script) come back already converted to Unicode.
     */
    public static List<String> extract(byte[] pdfBytes, PDDocument doc, int total, List<LegacyFontStripper.PageHint> hintsOut) throws IOException {
        int n = workers(total, pdfBytes == null ? 0 : pdfBytes.length, Runtime.getRuntime().availableProcessors());
        if (n <= 1) {
            return readRange(doc, 1, total, hintsOut);
        }
        LegacyFontStripper.PageHint[] hints = new LegacyFontStripper.PageHint[total];
        int[][] r = ranges(total, n);
        String[] out = new String[total];
        ExecutorService pool = Executors.newFixedThreadPool(n - 1, run -> {
            Thread t = new Thread(run, "pdf-page-reader");
            t.setDaemon(true);
            return t;
        });
        try {
            List<Future<List<String>>> parts = new ArrayList<>();
            for (int k = 1; k < n; k++) {
                final int from = r[k][0], to = r[k][1];
                parts.add(pool.submit(() -> {
                    try (PDDocument own = Loader.loadPDF(pdfBytes)) {
                        List<LegacyFontStripper.PageHint> h = new ArrayList<>();
                        List<String> texts = readRange(own, from, to, h);
                        putHints(hints, from, h);
                        return texts;
                    }
                }));
            }
            List<LegacyFontStripper.PageHint> h0 = new ArrayList<>();
            put(out, r[0][0], readRange(doc, r[0][0], r[0][1], h0));          // the calling thread reads the first range meanwhile
            putHints(hints, r[0][0], h0);
            for (int k = 1; k < n; k++) {
                List<String> got;
                try {
                    got = parts.get(k - 1).get();
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                    throw new IOException("Reading the PDF was interrupted", e);
                } catch (Exception e) {
                    List<LegacyFontStripper.PageHint> hk = new ArrayList<>();
                    got = readRange(doc, r[k][0], r[k][1], hk);              // fall back: read that range here, one page after another
                    putHints(hints, r[k][0], hk);
                }
                put(out, r[k][0], got);
            }
        } finally {
            pool.shutdownNow();
        }
        if (hintsOut != null) {
            for (LegacyFontStripper.PageHint h : hints) {
                hintsOut.add(h == null ? LegacyFontStripper.PageHint.NONE : h);
            }
        }
        return new ArrayList<>(Arrays.asList(out));
    }

    private static void putHints(LegacyFontStripper.PageHint[] hints, int from, List<LegacyFontStripper.PageHint> h) {
        for (int j = 0; j < h.size() && from - 1 + j < hints.length; j++) {
            hints[from - 1 + j] = h.get(j);
        }
    }

    /** Pages from..to of an open document, one stripper (the same settings as before: sorted by position). */
    public static List<String> readRange(PDDocument doc, int from, int to) throws IOException {
        return readRange(doc, from, to, null);
    }

    /* V5.3.3.1: the stripper is now LegacyFontStripper (a PDFTextStripper that converts Nudi / Baraha words to Unicode Kannada and notes old fonts).
       V5.3.3 line kept: PDFTextStripper stripper = new PDFTextStripper(); */
    public static List<String> readRange(PDDocument doc, int from, int to, List<LegacyFontStripper.PageHint> hintsOut) throws IOException {
        LegacyFontStripper stripper = new LegacyFontStripper();
        stripper.setSortByPosition(true);
        List<String> out = new ArrayList<>(Math.max(0, to - from + 1));
        for (int i = from; i <= to; i++) {
            stripper.setStartPage(i);
            stripper.setEndPage(i);
            out.add(com.org.pdfplatform.legacy.IndicTextRepair.repair(ScriptNormalizer.normalize(stripper.finish(stripper.getText(doc)))).strip());   // V5.3.3.2: doubled vowel signs of some Unicode fonts
            if (hintsOut != null) {
                hintsOut.add(stripper.pageHint());
            }
        }
        return out;
    }

    private static void put(String[] out, int from, List<String> texts) {
        for (int j = 0; j < texts.size(); j++) {
            out[from - 1 + j] = texts.get(j);
        }
    }
}
