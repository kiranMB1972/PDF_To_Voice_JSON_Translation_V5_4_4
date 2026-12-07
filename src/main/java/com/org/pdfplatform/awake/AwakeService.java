package com.org.pdfplatform.awake;

import jakarta.annotation.PreDestroy;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicLong;
import java.util.function.IntPredicate;
import java.util.function.LongSupplier;
import java.util.stream.Collectors;

/**
 * V5.4.4 - NEW (its own service, its own controller {@link AwakeController}, its own filter {@link AwakeWakeFilter}). THE AWAKE GUARD.
 * <p>
 * Owner, 7 Dec 2026: "Application is going to the Idle state too soon ... 'Cannot reach the server' ... The application must wait unconditionally.
 * If the waiting costs the MS Edge window, then auto pause the server. And it must quickly recover and respond ... If the cursor is moved over the
 * application, the Camel server must immediately notice and respond with some awakened response."
 * <p>
 * What it does (nothing here changes Analyze / Play / translation / voices):
 * <ol>
 *   <li><b>REST ("pause")</b> - when the page says it is hidden or unused for long ({@code POST /api/v1/awake/rest}), or when no page has talked to this
 *       application for {@code awake.auto-rest-minutes} (Edge froze the tab), the application RESTS: on Windows its own process goes to BelowNormal priority
 *       and the Java heap is handed back to Windows (one full GC - SerialGC shrinks the heap), so Edge and the PC get the memory and the CPU.
 *       Nothing is stopped, no port is closed - the server keeps listening, so it can never "disappear".</li>
 *   <li><b>WAKE</b> - the first request of any kind ({@link AwakeWakeFilter}), a mouse move over the page or a key ({@code POST /api/v1/awake/wake}) ends the
 *       rest at once: Normal priority again, and every Camel microservice (8098, 8099, 8101-8104) is called in parallel (CompletableFuture, virtual
 *       threads) so they are warm too, and Kong (8000) is checked in the same breath. The answer says which Camel services answered - the page shows it as the DARCL robot's "awake" wave.</li>
 *   <li><b>LOG</b> - every rest / wake / long wait of the page is written to {@code logs/awake-guard.log}, which "Log check" lists by itself.</li>
 * </ol>
 * Non-blocking: rest / wake return at once; the OS priority call, the GC and the Camel calls run on one ordered worker (rest and wake can never overtake
 * each other) and on virtual threads.
 */
@Service
public class AwakeService {

    /** changes the priority of this process; replaceable in the tests */
    public interface PriorityPort { void low(boolean low); }

    /** calls one Camel service; true = it answered (any HTTP status counts: the JVM is awake) */
    public interface CamelPort { boolean poke(int port); }

    private static final DateTimeFormatter STAMP = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");

    private final AtomicBoolean resting = new AtomicBoolean(false);
    private final AtomicLong rests = new AtomicLong(), wakes = new AtomicLong();
    private final long startedAt;
    private volatile long lastSeen, restSince, lastWakeAt;
    private volatile String restReason = "", lastWakeReason = "";
    private volatile Map<Integer, Boolean> camel = Map.of();

    private final Path logFile;
    private final PriorityPort priority;
    private final CamelPort camelPort;
    private final List<Integer> camelPorts;
    private final int kongPort;                          // V5.4.4: Kong (8000) is checked on every wake too - 0 = not checked
    private volatile Boolean kong = null;
    private final long autoRestMs;
    private final LongSupplier clock;
    private final boolean gcOnRest;
    private final ExecutorService ordered = Executors.newSingleThreadExecutor(r -> { Thread t = new Thread(r, "awake-guard"); t.setDaemon(true); return t; });
    private final ScheduledExecutorService watch;

    @org.springframework.beans.factory.annotation.Autowired
    public AwakeService(@Value("${activity.log.folder:logs}") String folder,
                        @Value("${awake.camel-ports:8098,8099,8101,8102,8103,8104}") String camelPorts,
                        @Value("${awake.kong-port:8000}") int kongPort,
                        @Value("${awake.auto-rest-minutes:20}") long autoRestMinutes,
                        @Value("${awake.lower-priority:true}") boolean lowerPriority) {
        this(Path.of(folder).resolve("awake-guard.log"),
             lowerPriority ? new OsPriority() : low -> { },
             new HttpCamel(),
             parsePorts(camelPorts),
             kongPort,
             Math.max(0, autoRestMinutes) * 60_000L,
             System::currentTimeMillis,
             true,
             true);
    }

    /** for the tests: no OS calls, no network, own clock, no background timer */
    AwakeService(Path logFile, PriorityPort priority, CamelPort camelPort, List<Integer> camelPorts, int kongPort, long autoRestMs, LongSupplier clock, boolean gcOnRest, boolean autoTimer) {
        this.logFile = logFile;
        this.priority = Objects.requireNonNull(priority);
        this.camelPort = Objects.requireNonNull(camelPort);
        this.camelPorts = List.copyOf(camelPorts);
        this.kongPort = kongPort;
        this.autoRestMs = autoRestMs;
        this.clock = clock;
        this.gcOnRest = gcOnRest;
        this.startedAt = clock.getAsLong();
        this.lastSeen = startedAt;
        if (autoTimer && autoRestMs > 0) {
            watch = Executors.newSingleThreadScheduledExecutor(r -> { Thread t = new Thread(r, "awake-guard-watch"); t.setDaemon(true); return t; });
            watch.scheduleWithFixedDelay(this::autoRest, 60, 60, TimeUnit.SECONDS);        // one look a minute - costs nothing
        } else {
            watch = null;
        }
    }

    // ------------------------------------------------------------------ the page's calls

    /** the heartbeat of the page: tiny, never wakes anything heavy (a ping while resting is answered but does not end the rest) */
    public Map<String, Object> ping() {
        lastSeen = clock.getAsLong();
        return state();
    }

    /** the page is hidden / unused: rest. Returns at once. */
    public Map<String, Object> rest(String reason) {
        lastSeen = clock.getAsLong();
        if (resting.compareAndSet(false, true)) {
            restSince = clock.getAsLong();
            restReason = clean(reason, "page asked");
            rests.incrementAndGet();
            log("REST   " + restReason + " - priority BelowNormal, memory handed back to Windows; the server keeps listening");
            ordered.execute(() -> {
                safe(() -> priority.low(true));
                if (gcOnRest) System.gc();
            });
        }
        return state();
    }

    /** a mouse move, a key, a click or any request: wake at once. Returns at once; the Camel services are poked in the background. */
    public CompletableFuture<Map<String, Object>> wake(String reason, long pageWaitedMs) {
        long now = clock.getAsLong();
        lastSeen = now;
        String why = clean(reason, "page");
        boolean wasResting = resting.compareAndSet(true, false);
        if (wasResting) {
            wakes.incrementAndGet();
            lastWakeAt = now;
            lastWakeReason = why;
            log("WAKE   " + why + " - after " + ((now - restSince) / 1000) + " s of rest; priority Normal");
            ordered.execute(() -> safe(() -> priority.low(false)));
        }
        if (pageWaitedMs > 3000) log("WARN   the page waited " + (pageWaitedMs / 1000) + " s for this application to answer (" + why + ")");
        CompletableFuture<Map<Integer, Boolean>> poke = pokeCamel();
        return poke.thenApply(c -> {
            Map<String, Object> m = state();
            m.put("woke", wasResting);
            m.put("reason", why);
            return m;
        });
    }

    /** called by {@link AwakeWakeFilter} for every /api/ request: a real request always ends the rest */
    public void touch(String path) {
        lastSeen = clock.getAsLong();
        if (resting.get()) wake("request " + clean(path, "?"), 0);
    }

    public Map<String, Object> state() {
        Map<String, Object> m = new LinkedHashMap<>();
        long now = clock.getAsLong();
        m.put("ok", true);
        m.put("name", "awake-guard");
        m.put("resting", resting.get());
        m.put("restReason", resting.get() ? restReason : "");
        m.put("restSeconds", resting.get() ? (now - restSince) / 1000 : 0);
        m.put("upSeconds", (now - startedAt) / 1000);
        m.put("rests", rests.get());
        m.put("wakes", wakes.get());
        m.put("lastWakeReason", lastWakeReason);
        Map<String, Boolean> c = new LinkedHashMap<>();
        camel.forEach((p, up) -> c.put(String.valueOf(p), up));
        m.put("camel", c);
        m.put("camelAwake", camel.values().stream().filter(Boolean::booleanValue).count());
        m.put("kong", kong == null ? "not checked" : kong ? "UP" : "not running");
        return m;
    }

    public boolean isResting() { return resting.get(); }

    // ------------------------------------------------------------------ inside

    /** no page has talked to us for a long time (Edge froze or closed the tab): rest by ourselves */
    void autoRest() {
        if (autoRestMs <= 0 || resting.get()) return;
        long idle = clock.getAsLong() - lastSeen;
        if (idle >= autoRestMs) rest("no page activity for " + (idle / 60_000) + " min");
    }

    /** every Camel service in parallel (virtual threads), each with its own short limit; the answer is ready when the slowest one answered or gave up */
    CompletableFuture<Map<Integer, Boolean>> pokeCamel() {
        ExecutorService vt = Executors.newVirtualThreadPerTaskExecutor();
        CompletableFuture<Void> k = kongPort > 0 ? CompletableFuture.runAsync(() -> kong = pokeSafe(kongPort), vt) : CompletableFuture.completedFuture(null);
        if (camelPorts.isEmpty()) return k.thenApply(v -> Map.<Integer, Boolean>of()).whenComplete((r, e) -> vt.shutdown());
        List<CompletableFuture<Map.Entry<Integer, Boolean>>> calls = camelPorts.stream()
                .map(p -> CompletableFuture.supplyAsync(() -> Map.entry(p, pokeSafe(p)), vt))
                .toList();
        List<CompletableFuture<?>> all = new java.util.ArrayList<>(calls); all.add(k);
        return CompletableFuture.allOf(all.toArray(CompletableFuture[]::new))
                .thenApply(v -> {
                    Map<Integer, Boolean> r = calls.stream().map(CompletableFuture::join)
                            .collect(Collectors.toMap(Map.Entry::getKey, Map.Entry::getValue, (a, b) -> a, LinkedHashMap::new));
                    camel = r;
                    return r;
                })
                .whenComplete((r, e) -> vt.shutdown());
    }

    private boolean pokeSafe(int port) { try { return camelPort.poke(port); } catch (RuntimeException e) { return false; } }

    static List<Integer> parsePorts(String s) {
        if (s == null || s.isBlank()) return List.of();
        return Arrays.stream(s.split("[,;\\s]+")).map(String::trim).filter(x -> x.matches("\\d{2,5}")).map(Integer::valueOf).distinct().toList();
    }

    static String clean(String s, String dflt) {
        if (s == null || s.isBlank()) return dflt;
        String t = s.replaceAll("[\\r\\n\\t]+", " ").trim();
        return t.length() > 120 ? t.substring(0, 120) : t;
    }

    void log(String m) {
        if (logFile == null) return;
        String line = LocalDateTime.now().format(STAMP) + "  " + m + System.lineSeparator();
        ordered.execute(() -> {
            try {
                if (logFile.getParent() != null) Files.createDirectories(logFile.getParent());
                Files.writeString(logFile, line, StandardOpenOption.CREATE, StandardOpenOption.APPEND);
            } catch (IOException ignored) { /* a log that cannot be written never stops the guard */ }
        });
    }

    /** for the tests: wait until the ordered worker has done everything handed to it so far */
    void drain() {
        try { ordered.submit(() -> { }).get(5, TimeUnit.SECONDS); } catch (Exception ignored) { }
    }

    private static void safe(Runnable r) { try { r.run(); } catch (RuntimeException ignored) { } }

    @PreDestroy
    void close() {
        if (watch != null) watch.shutdownNow();
        ordered.shutdown();
    }

    // ------------------------------------------------------------------ the real OS / network ports

    /** Windows: this process to BelowNormal / Normal (PowerShell, hidden, no admin rights needed to lower or restore our own priority). Elsewhere: nothing. */
    static final class OsPriority implements PriorityPort {
        @Override public void low(boolean low) {
            if (!System.getProperty("os.name", "").toLowerCase(Locale.ROOT).contains("win")) return;
            long pid = ProcessHandle.current().pid();
            try {
                Process p = new ProcessBuilder("powershell", "-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command",
                        "(Get-Process -Id " + pid + ").PriorityClass = '" + (low ? "BelowNormal" : "Normal") + "'")
                        .redirectErrorStream(true).redirectOutput(ProcessBuilder.Redirect.DISCARD).start();
                p.waitFor(15, TimeUnit.SECONDS);
            } catch (IOException e) {
                /* no PowerShell: the rest is then only the memory hand-back */
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        }
    }

    /** GET http://127.0.0.1:port/ with a 2.5 s limit. Any HTTP answer (200, 404 ...) = the Camel JVM is awake. */
    static final class HttpCamel implements CamelPort {
        private final HttpClient http = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).connectTimeout(Duration.ofMillis(1500)).build();
        @Override public boolean poke(int port) {
            try {
                HttpRequest rq = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/")).timeout(Duration.ofMillis(2500)).GET().build();
                http.send(rq, HttpResponse.BodyHandlers.discarding());
                return true;
            } catch (IOException e) {
                return false;
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                return false;
            }
        }
    }

    /** used by the tests: a port test as a lambda */
    static CamelPort camel(IntPredicate up) { return up::test; }
}
