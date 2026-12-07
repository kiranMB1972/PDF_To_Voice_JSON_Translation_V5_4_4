package com.org.pdfplatform.prewarm;

import com.org.pdfplatform.model.DocumentAnalysisModel;
import com.org.pdfplatform.model.PageModel;
import com.org.pdfplatform.service.DocumentIntelligenceService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import java.util.stream.IntStream;
import java.util.stream.Stream;

/**
 * V5.2.2 - NEW. DARCL's START-UP PRE-TRANSLATION ("offline job").
 *
 * <p>Why: on a slow / 8 GB school PC Microsoft Edge needs MINUTES to load a language model into memory, and no script can load it for Edge (the model lives
 * inside the browser). So the first page of the chosen language was not on screen - "Reading now" stayed empty. This job runs by itself when the application
 * has started (and again when Application_run.bat / Run_All.bat ask for it): it takes
 * <ol>
 *   <li>the LAST file analysed in this application (kept in the permanent store), otherwise the HEAVIEST of the newest PDFs in the Downloads folder,</li>
 *   <li>its first {@code pages} readable pages (same page numbers and same text the reader shows),</li>
 *   <li>the last {@code languages} languages chosen (Kannada when none was chosen yet),</li>
 * </ol>
 * and translates every page x language AT THE SAME TIME (CompletableFuture on Java 21 virtual threads, at most {@code parallel} calls in flight) through the
 * online engine that has a key on this PC (Google Cloud Translation via GOOGLE_API_KEY, else Azure, else Sarvam) - the same engine the quick lane uses.
 * The pages are kept on this PC; when that file is opened, the browser (js/v53-prewarm.js) shows them at once. Pages already pre-translated are skipped.
 *
 * <p>No online key = nothing is sent anywhere and the report says so plainly (that is also why the quick lane could not rescue a page).
 */
public class PrewarmService implements AutoCloseable {

    private static final Logger log = LoggerFactory.getLogger(PrewarmService.class);

    /** What one run did - shown by the batch files and at /api/v1/prewarm/status. */
    public record Report(String trigger, String state, String source, String fileName, String fp, String engine, List<String> languages,
                         int pagesReady, int pagesNew, int pagesFailed, long millis, String message) { }

    /** Settings (application.yml: app.prewarm.*). */
    public record Settings(boolean enabled, int pages, int languages, int parallel, boolean scanDownloads, Path downloads, int recentPdfs,
                           long maxPdfBytes, Duration hubWait, String defaultLanguage) { }

    private record Job(int page, String text, String lang) { }

    private final DocumentIntelligenceService reader;
    private final PrewarmStore store;
    private final HubClient hub;
    private final Settings cfg;
    private final ExecutorService vthreads = Executors.newVirtualThreadPerTaskExecutor();
    private final AtomicReference<CompletableFuture<Report>> running = new AtomicReference<>();
    private volatile Report last = new Report("none", "IDLE", null, null, null, null, List.of(), 0, 0, 0, 0, "Not run yet.");

    public PrewarmService(DocumentIntelligenceService reader, PrewarmStore store, HubClient hub, Settings cfg) {
        this.reader = reader;
        this.store = store;
        this.hub = hub;
        this.cfg = cfg;
    }

    public PrewarmStore store() {
        return store;
    }

    public Report last() {
        return last;
    }

    public boolean busy() {
        CompletableFuture<Report> f = running.get();
        return f != null && !f.isDone();
    }

    /** Starts a run, or returns the run already going (a second click / batch call never starts a second job). */
    public CompletableFuture<Report> run(String trigger) {
        if (!cfg.enabled()) {
            return CompletableFuture.completedFuture(last = report(trigger, "OFF", null, null, null, null, List.of(), 0, 0, 0, 0,
                    "Switched off (app.prewarm.enabled=false)."));
        }
        while (true) {
            CompletableFuture<Report> cur = running.get();
            if (cur != null && !cur.isDone()) {
                return cur;
            }
            CompletableFuture<Report> mine = new CompletableFuture<>();
            if (running.compareAndSet(cur, mine)) {
                last = report(trigger, "RUNNING", null, null, null, null, List.of(), 0, 0, 0, 0, "Pre-translating the first pages ...");
                CompletableFuture.supplyAsync(() -> work(trigger), vthreads)
                        .exceptionally(e -> report(trigger, "FAILED", null, null, null, null, List.of(), 0, 0, 0, 0, String.valueOf(e.getMessage())))
                        .thenAccept(r -> {
                            last = r;
                            log.info("DARCL pre-translate [{}]: {} - {}", r.trigger(), r.state(), r.message());
                            mine.complete(r);
                        });
                return mine;
            }
        }
    }

    // ------------------------------------------------------------------ the job

    Report work(String trigger) {
        long t0 = System.currentTimeMillis();
        store.prune();
        // 1. which file
        Optional<Source> src = source();
        if (src.isEmpty()) {
            return report(trigger, "NOTHING", null, null, null, null, List.of(), 0, 0, 0, ms(t0),
                    "No file yet: open a PDF once (or keep one in Downloads) - the next start pre-translates its first pages.");
        }
        Source s = src.get();
        byte[] bytes;
        String fp;
        try {
            bytes = Files.readAllBytes(s.file());
            fp = PrewarmStore.fingerprint(bytes);
        } catch (IOException | OutOfMemoryError e) {
            return report(trigger, "FAILED", s.kind(), s.name(), null, null, List.of(), 0, 0, 0, ms(t0), "Could not read " + s.name() + ": " + e.getMessage());
        }
        store.touch(fp);
        // 2. which languages (newest first; Kannada when none was chosen yet)
        List<String> langs = Stream.concat(store.languages().stream(), Stream.of(cfg.defaultLanguage()))
                .distinct().limit(Math.max(1, cfg.languages())).toList();
        // 3. the first readable pages - the SAME text and page numbers the reader uses (DocumentIntelligenceService, first pages only)
        DocumentAnalysisModel doc;
        try {
            doc = reader.analyzeFirst(bytes, s.name(), Math.max(cfg.pages() * 4, 8));
        } catch (RuntimeException e) {
            return report(trigger, "FAILED", s.kind(), s.name(), fp, null, langs, 0, 0, 0, ms(t0), "Could not read the pages: " + e.getMessage());
        }
        String detected = doc.detectedLanguage() == null ? "en" : doc.detectedLanguage();
        List<PageModel> pages = doc.pages();
        List<Integer> first = IntStream.range(0, pages.size())
                .filter(i -> readable(pages.get(i)))
                .limit(cfg.pages()).boxed().toList();
        if (first.isEmpty()) {
            return report(trigger, "NOTHING", s.kind(), s.name(), fp, null, langs, 0, 0, 0, ms(t0), "The first pages of " + s.name() + " have no readable text (pictures only).");
        }
        // 4. only what is not there yet (a restart costs nothing)
        List<Job> todo = langs.stream()
                .filter(l -> !l.equals(detected))
                .flatMap(l -> first.stream().map(i -> new Job(i, text(pages.get(i)), l)))
                .filter(j -> !store.hasPage(fp, j.lang(), j.page()))
                .toList();
        int already = (int) langs.stream().filter(l -> !l.equals(detected)).flatMap(l -> first.stream().filter(i -> store.hasPage(fp, l, i))).count();
        if (todo.isEmpty()) {
            return report(trigger, "READY", s.kind(), s.name(), fp, "saved", langs, already, 0, 0, ms(t0),
                    already + " page(s) of " + s.name() + " already pre-translated (" + String.join(", ", langs) + ").");
        }
        // 5. the online engine (the language hub may still be starting: wait for it, but not for ever)
        if (!waitForHub()) {
            return report(trigger, "NO_HUB", s.kind(), s.name(), fp, null, langs, already, 0, todo.size(), ms(t0),
                    "The language hub (port 8097) did not answer - nothing pre-translated this time.");
        }
        Optional<String> engine = hub.onlineEngine();
        if (engine.isEmpty()) {
            return report(trigger, "NO_KEY", s.kind(), s.name(), fp, null, langs, already, 0, todo.size(), ms(t0),
                    "No online translator key on this PC (GOOGLE_API_KEY is not set for the application) - Edge must load each language itself, which is slow on this PC.");
        }
        // 6. every page x language at once: CompletableFuture per job on virtual threads, at most `parallel` calls in flight (the provider's rate limit)
        Semaphore gate = new Semaphore(Math.max(1, cfg.parallel()));
        List<CompletableFuture<HubClient.Answer>> calls = todo.stream()
                .map(j -> CompletableFuture.supplyAsync(() -> {
                    gate.acquireUninterruptibly();
                    try {
                        HubClient.Answer a = hub.translate(j.text(), detected, j.lang(), engine.get());
                        if (a.ok()) {
                            store.putPage(fp, j.lang(), j.page(), new PrewarmStore.Page(a.text(), "darcl-" + a.engine()));
                        }
                        return a;
                    } finally {
                        gate.release();
                    }
                }, vthreads).orTimeout(60, TimeUnit.SECONDS).exceptionally(e -> HubClient.Answer.fail("TIMEOUT", String.valueOf(e.getMessage()))))
                .toList();
        CompletableFuture.allOf(calls.toArray(CompletableFuture[]::new)).join();
        List<HubClient.Answer> answers = calls.stream().map(CompletableFuture::join).toList();
        int ok = (int) answers.stream().filter(HubClient.Answer::ok).count();
        int failed = answers.size() - ok;
        String why = answers.stream().filter(a -> !a.ok()).findFirst().map(a -> " First problem: " + a.code() + (a.message() == null || a.message().isBlank() ? "" : " - " + a.message())).orElse("");
        String state = ok == 0 ? "ENGINE_FAILED" : failed == 0 ? "READY" : "PARTLY";
        String msg = ok + " new page(s) of " + s.name() + " pre-translated into " + String.join(", ", langs) + " with " + engine.get()
                + (already > 0 ? " (" + already + " already there)" : "") + "." + why;
        if (ok == 0) {
            msg = "The online translator (" + engine.get() + ") answered with errors - check the key / quota." + why;
        }
        return report(trigger, state, s.kind(), s.name(), fp, engine.get(), langs, already + ok, ok, failed, ms(t0), msg);
    }

    private boolean waitForHub() {
        long end = System.currentTimeMillis() + cfg.hubWait().toMillis();
        while (true) {
            if (hub.up()) {
                return true;
            }
            if (System.currentTimeMillis() > end) {
                return false;
            }
            try {
                Thread.sleep(2500);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                return false;
            }
        }
    }

    // ------------------------------------------------------------------ which file

    record Source(Path file, String name, String kind) { }

    Optional<Source> source() {
        Optional<PrewarmStore.LastDoc> lastDoc = store.lastDocument();
        if (lastDoc.isPresent()) {
            return Optional.of(new Source(lastDoc.get().file(), lastDoc.get().fileName(), "last-upload"));
        }
        if (!cfg.scanDownloads() || cfg.downloads() == null) {
            return Optional.empty();
        }
        return heaviestRecentPdf(cfg.downloads(), cfg.recentPdfs(), cfg.maxPdfBytes())
                .map(p -> new Source(p, p.getFileName().toString(), "downloads"));
    }

    /** Of the {@code recent} newest PDFs in a folder (not its sub-folders), the biggest one under {@code maxBytes}. */
    static Optional<Path> heaviestRecentPdf(Path dir, int recent, long maxBytes) {
        if (dir == null || !Files.isDirectory(dir)) {
            return Optional.empty();
        }
        try (Stream<Path> s = Files.list(dir)) {
            return s.filter(Files::isRegularFile)
                    .filter(p -> p.getFileName().toString().toLowerCase(Locale.ROOT).endsWith(".pdf"))
                    .filter(p -> size(p) > 0 && size(p) <= maxBytes)
                    .sorted(Comparator.comparingLong(PrewarmService::modified).reversed())
                    .limit(Math.max(1, recent))
                    .max(Comparator.comparingLong(PrewarmService::size));
        } catch (IOException | java.io.UncheckedIOException e) {
            return Optional.empty();
        }
    }

    static boolean readable(PageModel p) {
        return p != null && p.readable() && p.blocks() != null && !p.blocks().isEmpty() && "TEXT".equals(p.blocks().get(0).type())
                && p.blocks().get(0).content() != null && !p.blocks().get(0).content().isBlank();
    }

    /** The page text as the reader has it; table-of-contents dot leaders shortened (as js/edge-translate.js tidy() does). */
    static String text(PageModel p) {
        return p.blocks().get(0).content().replaceAll("(?:[ \\t]*[.\\u00B7\\u2026][ \\t]*){4,}", " ... ").strip();
    }

    private static long size(Path p) {
        try {
            return Files.size(p);
        } catch (IOException e) {
            return -1;
        }
    }

    private static long modified(Path p) {
        try {
            return Files.getLastModifiedTime(p).toMillis();
        } catch (IOException e) {
            return 0;
        }
    }

    private static long ms(long t0) {
        return System.currentTimeMillis() - t0;
    }

    private static Report report(String trigger, String state, String source, String name, String fp, String engine, List<String> langs,
                                 int ready, int fresh, int failed, long millis, String msg) {
        return new Report(trigger, state, source, name, fp, engine, new ArrayList<>(langs), ready, fresh, failed, millis, msg);
    }

    @Override
    public void close() {
        vthreads.shutdownNow();
    }
}
