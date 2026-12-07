package com.org.pdfplatform.pageahead;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.DisposableBean;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.net.ConnectException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;
import java.util.function.LongSupplier;

/**
 * V5.4.3 - PAGE-AHEAD: the page in front of the child is translated the moment its Original text is on screen, and the next pages are translated
 * BEFORE the child gets there, so "Next" / a random page jump speaks at once instead of showing "Loading page N...".
 *
 * <ul>
 *   <li>Every page is its own {@link CompletableFuture} on a virtual-thread executor (translation is network wait, not CPU - a slow school PC is not loaded);
 *       a {@link Semaphore} keeps at most {@code page-ahead.parallel} calls in flight so the free online endpoint is never flooded.</li>
 *   <li>Content-addressed: the key is SHA-256(source | target | page text). A page already finished - or still running because the window fed it a moment
 *       ago - is never translated twice: the request JOINS the running future (that is what makes "Next" instant).</li>
 *   <li>Engine: through the existing language hub (port 8097) - the Google Cloud key when it is set on this PC, otherwise the free Google web translator (gtx).</li>
 *   <li>OFFLINE / hub down / rate-limited: the service steps aside at once for a cool-down ({@code OFFLINE} answer in 0 ms) and the page's own Edge
 *       translator works exactly as before. Nothing here is ever required for the application to work.</li>
 * </ul>
 * A new, separate microservice (own package, own controller {@code /api/v1/page-ahead}); no existing class is changed.
 */
@Service
public class PageAheadService implements DisposableBean {

    private static final Logger log = LoggerFactory.getLogger(PageAheadService.class);

    /** One translated page (or why not). */
    public record Result(boolean ok, String translation, String engine, String code, String message, long millis) {
        static Result fail(String code, String message) { return new Result(false, null, null, code, message, 0); }
    }

    /** The language hub, as one small port (tests use a fake). */
    public interface HubPort {
        /** POST /translate -> {status, body}. Throws on a connection problem. */
        Reply translate(String text, String source, String target, String engine) throws Exception;
        /** GET /status -> body, or null. */
        String status() throws Exception;
        record Reply(int status, String body) { }
    }

    static final String OFFLINE = "OFFLINE";
    static final String PENDING = "PENDING";

    private final HubPort hub;
    private final ObjectMapper json = new ObjectMapper();
    private final ExecutorService exec;
    private final Semaphore gate;
    private final int maxEntries;
    private final int maxChars;
    private final boolean enabled;
    private final LongSupplier clock;

    private final Map<String, CompletableFuture<Result>> pages = new ConcurrentHashMap<>();
    private final ConcurrentLinkedQueue<String> order = new ConcurrentLinkedQueue<>();
    private volatile long coolUntil = 0;
    private volatile String coolWhy = "";
    private volatile String engine = null;
    private volatile long engineAt = 0;

    private final AtomicLong started = new AtomicLong(), joined = new AtomicLong(), done = new AtomicLong(), failed = new AtomicLong(),
            steppedAside = new AtomicLong(), totalMs = new AtomicLong(), misses = new AtomicLong();

    @Autowired
    public PageAheadService(@Value("${coastal.service.url:http://localhost:8097/api/v1/coastal}") String hubUrl,
                            @Value("${page-ahead.enabled:true}") boolean enabled,
                            @Value("${page-ahead.parallel:4}") int parallel,
                            @Value("${page-ahead.max-pages:800}") int maxEntries,
                            @Value("${page-ahead.max-chars:12000}") int maxChars,
                            @Value("${page-ahead.hub-timeout-ms:12000}") long hubTimeoutMs) {
        this(httpHub(hubUrl, hubTimeoutMs), enabled, parallel, maxEntries, maxChars, System::currentTimeMillis);
    }

    PageAheadService(HubPort hub, boolean enabled, int parallel, int maxEntries, int maxChars, LongSupplier clock) {
        this.hub = hub;
        this.enabled = enabled;
        this.gate = new Semaphore(Math.max(1, parallel), true);
        this.maxEntries = Math.max(10, maxEntries);
        this.maxChars = Math.max(500, maxChars);
        this.clock = clock;
        this.exec = Executors.newThreadPerTaskExecutor(Thread.ofVirtual().name("page-ahead-", 0).factory());
        log.info("Page-Ahead ready: {} pages in parallel, {} (offline = steps aside, Edge translates as before)", Math.max(1, parallel), enabled ? "ON" : "OFF");
    }

    // ------------------------------------------------------------------ public API

    /** Translate (or join) one page; never blocks the caller. Completes with OFFLINE at once while the service has stepped aside. */
    public CompletableFuture<Result> translate(String text, String source, String target) {
        String t = text == null ? "" : text.strip();
        String src = blank(source) ? "auto" : source.trim();
        String tgt = target == null ? "" : target.trim();
        if (!enabled) { return CompletableFuture.completedFuture(Result.fail(OFFLINE, "Page-Ahead is switched off (page-ahead.enabled=false).")); }
        if (t.isEmpty() || tgt.isEmpty() || src.equals(tgt) || t.length() > maxChars) {
            return CompletableFuture.completedFuture(Result.fail("SKIPPED", "Nothing to do for this page here."));
        }
        String key = key(src, tgt, t);
        CompletableFuture<Result> have = pages.get(key);
        if (have != null) { joined.incrementAndGet(); return have; }
        if (cooling()) { steppedAside.incrementAndGet(); return CompletableFuture.completedFuture(Result.fail(OFFLINE, coolWhy)); }
        CompletableFuture<Result> mine = new CompletableFuture<>();
        have = pages.putIfAbsent(key, mine);
        if (have != null) { joined.incrementAndGet(); return have; }
        started.incrementAndGet();
        order.add(key);
        trim();
        exec.execute(() -> {
            Result r;
            try {
                gate.acquire();
                try {
                    r = cooling() ? Result.fail(OFFLINE, coolWhy) : run(t, src, tgt);
                } finally {
                    gate.release();
                }
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                r = Result.fail(OFFLINE, "Stopped.");
            } catch (RuntimeException e) {
                r = Result.fail("FAILED", e.getClass().getSimpleName());
            }
            if (r.ok()) { done.incrementAndGet(); totalMs.addAndGet(r.millis()); }
            else { failed.incrementAndGet(); pages.remove(key, mine); }       // a failure is never kept: the next request tries again
            mine.complete(r);
        });
        return mine;
    }

    /** Same, but the answer is given after at most {@code waitMs}: a page still running answers PENDING (it keeps running and is joined by the next call). */
    public CompletableFuture<Result> translate(String text, String source, String target, long waitMs) {
        CompletableFuture<Result> f = translate(text, source, target);
        if (f.isDone()) { return f; }
        if (waitMs <= 0) { return CompletableFuture.completedFuture(Result.fail(PENDING, "Started.")); }
        return f.copy().completeOnTimeout(Result.fail(PENDING, "Still translating - it keeps going."), Math.min(waitMs, 30000), TimeUnit.MILLISECONDS);
    }

    /** Starts the window (next pages, previous page) and returns how many were new. */
    public int warm(List<String> texts, String source, String target) {
        if (texts == null || cooling()) { return 0; }
        int n = 0;
        for (String x : texts.stream().limit(8).toList()) {
            String t = x == null ? "" : x.strip();
            if (t.isEmpty()) { continue; }
            boolean known = pages.containsKey(key(blank(source) ? "auto" : source.trim(), target == null ? "" : target.trim(), t));
            translate(t, source, target);
            if (!known) { n++; }
        }
        return n;
    }

    public Map<String, Object> status() {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("service", "page-ahead");
        m.put("enabled", enabled);
        m.put("online", !cooling());
        m.put("steppedAsideBecause", cooling() ? coolWhy : "");
        m.put("engine", engine == null ? "not chosen yet" : engine);
        m.put("pagesKept", pages.size());
        m.put("started", started.get());
        m.put("joined", joined.get());
        m.put("done", done.get());
        m.put("failed", failed.get());
        m.put("steppedAside", steppedAside.get());
        m.put("averageMs", done.get() == 0 ? 0 : totalMs.get() / done.get());
        m.put("parallel", gate.availablePermits() + "/" + (gate.availablePermits() + gate.getQueueLength()));
        return m;
    }

    public int clear() { int n = pages.size(); pages.clear(); order.clear(); coolUntil = 0; return n; }

    @Override
    public void destroy() { exec.shutdownNow(); }

    // ------------------------------------------------------------------ the work

    private Result run(String text, String src, String tgt) {
        long t0 = clock.getAsLong();
        String eng = engine();
        if (eng == null) { return Result.fail(OFFLINE, coolWhy); }
        Result r = once(text, src, tgt, eng, t0);
        if (r.ok() && !"auto".equals(src) && same(text, r.translation())) {          // the page was not in the stated language: let the translator find it
            r = once(text, "auto", tgt, eng, t0);
        }
        if (r.ok() && same(text, r.translation())) { return Result.fail("UNTRANSLATED", "The online translator gave the page back untranslated."); }
        if (r.ok()) { log.debug("page-ahead {}->{} {} chars in {} ms ({})", src, tgt, text.length(), r.millis(), r.engine()); }
        return r;
    }

    private Result once(String text, String src, String tgt, String eng, long t0) {
        try {
            HubPort.Reply rep = hub.translate(text, src, tgt, eng);
            JsonNode j = rep.body() == null || rep.body().isBlank() ? null : json.readTree(rep.body());
            if (rep.status() == 200 && j != null && j.hasNonNull("translation") && !j.get("translation").asText().isBlank()) {
                misses.set(0);
                return new Result(true, j.get("translation").asText(), "ahead-" + j.path("engine").asText(eng), "", "", clock.getAsLong() - t0);
            }
            String code = j == null ? "HTTP_" + rep.status() : j.path("code").asText("HTTP_" + rep.status());
            String msg = j == null ? "" : j.path("error").asText("");
            if (rep.status() == 429 || code.contains("RATE_LIMIT")) { cool(120_000, "The online translator asked to slow down - Edge translates on this PC for 2 minutes."); }
            else if (rep.status() == 503 || code.contains("UNREACHABLE") || code.contains("OFFLINE")) { cool(45_000, "No internet - Edge translates on this PC."); }
            else if (code.contains("NO_ENGINE") || code.contains("KEY")) { engine = null; engineAt = 0; }
            else if (misses.incrementAndGet() >= 2) { cool(45_000, "The online translator failed twice in a row (" + code + ") - Edge translates on this PC."); misses.set(0); }
            return Result.fail(code, msg);
        } catch (ConnectException e) {
            cool(30_000, "The language hub (port 8097) is not running - Edge translates on this PC.");
            return Result.fail(OFFLINE, coolWhy);
        } catch (Exception e) {
            String why = e.getClass().getSimpleName();
            if (why.contains("Timeout")) { cool(30_000, "The online translator is slow right now - Edge translates on this PC."); }
            return Result.fail(OFFLINE, why);
        }
    }

    /** google (key set on this PC) first, else the free web translator; asked again every 5 minutes. null = nothing online. */
    private String engine() {
        long now = clock.getAsLong();
        if (engine != null && now - engineAt < 300_000) { return engine; }
        try {
            String body = hub.status();
            String pick = null;
            if (body != null) {
                for (String want : new String[] {"google", "gtx"}) {
                    for (JsonNode e : json.readTree(body).path("engines")) {
                        if (pick == null && want.equals(e.path("id").asText()) && e.path("configured").asBoolean(false)) { pick = want; }
                    }
                }
            }
            engine = pick;
            engineAt = now;
            if (pick == null) { cool(300_000, "No online translator is set up in the language hub - Edge translates on this PC."); }
            else { log.info("Page-Ahead engine: {}", pick); }
            return pick;
        } catch (ConnectException e) {
            cool(30_000, "The language hub (port 8097) is not running - Edge translates on this PC.");
        } catch (Exception e) {
            cool(30_000, "The language hub did not answer - Edge translates on this PC.");
        }
        return null;
    }

    // ------------------------------------------------------------------ helpers

    private boolean cooling() { return clock.getAsLong() < coolUntil; }

    private void cool(long ms, String why) {
        if (!cooling()) { log.info("Page-Ahead steps aside for {} s: {}", ms / 1000, why); }
        coolWhy = why;
        coolUntil = clock.getAsLong() + ms;
    }

    private void trim() {
        while (pages.size() > maxEntries) {
            String old = order.poll();
            if (old == null) { break; }
            CompletableFuture<Result> f = pages.get(old);
            if (f != null && f.isDone()) { pages.remove(old, f); }
            else if (f != null) { order.add(old); break; }                         // still running: keep it
        }
    }

    static boolean same(String a, String b) { return a != null && b != null && norm(a).equals(norm(b)); }

    private static String norm(String s) { return s.replaceAll("\\s+", " ").trim(); }

    private static boolean blank(String s) { return s == null || s.isBlank(); }

    static String key(String src, String tgt, String text) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(md.digest((src + '|' + tgt + '|' + text).getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            return src + '|' + tgt + '|' + text.hashCode() + '|' + text.length();
        }
    }

    private static HubPort httpHub(String hubUrl, long timeoutMs) {
        String base = hubUrl.replaceAll("/+$", "");
        HttpClient http = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).connectTimeout(Duration.ofSeconds(2)).build();
        ObjectMapper m = new ObjectMapper();
        Duration to = Duration.ofMillis(Math.max(2000, timeoutMs));
        return new HubPort() {
            @Override
            public Reply translate(String text, String source, String target, String engine) throws Exception {
                Map<String, Object> body = new LinkedHashMap<>();
                body.put("text", text);
                body.put("source", source);
                body.put("target", target);
                body.put("engine", engine);
                HttpRequest req = HttpRequest.newBuilder(URI.create(base + "/translate")).timeout(to)
                        .header("Content-Type", "application/json; charset=utf-8")
                        .POST(HttpRequest.BodyPublishers.ofString(m.writeValueAsString(body), StandardCharsets.UTF_8)).build();
                HttpResponse<String> r = http.send(req, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
                return new Reply(r.statusCode(), r.body());
            }

            @Override
            public String status() throws Exception {
                HttpResponse<String> r = http.send(HttpRequest.newBuilder(URI.create(base + "/status")).timeout(Duration.ofSeconds(4)).GET().build(),
                        HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
                return r.statusCode() == 200 ? r.body() : null;
            }
        };
    }
}
