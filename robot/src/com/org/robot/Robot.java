package com.org.robot;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.nio.channels.FileChannel;
import java.nio.channels.FileLock;
import java.nio.file.*;
import java.time.LocalDateTime;
import java.util.*;
import java.net.HttpURLConnection;
import java.net.SocketTimeoutException;
import java.net.URI;

/**
 * THE ROBOT (V4.4.4.4.2). One cross-platform supervisor for a client edition - the same code on Windows, Linux and macOS.
 *   java -jar robot.jar            start everything, keep it alive, open Microsoft Edge
 *   java -jar robot.jar stop       ask a running robot to stop everything
 *   java -jar robot.jar doctor     check the folder, jars, disk and ports and say what is wrong in plain words
 * It starts the services in order, waits until each port answers, restarts a service that dies (with a pause, and gives up
 * after too many crashes instead of looping forever), never starts a second copy, and stops every child when it stops.
 * Settings (all optional) in config/robot.properties.
 */
public final class Robot {
    record Svc(String name, int port, boolean optional) { Svc(String name, int port) { this(name, port, false); } String jar() { return name + ".jar"; } }   // V5.0.1: optional = "name:port?" (started only when its jar is there)
    static final class Run {
        final Svc svc; Process proc; final Deque<Long> crashes = new ArrayDeque<>(); boolean failed;
        long retryAt;                                                                 // V5.4.4: when a service that "kept stopping" is tried again (never given up for ever)
        volatile int hung; volatile long ms = -1; volatile boolean probing;     // V5.4.4: consecutive probes that were listened to but never answered; last answer time
        Run(Svc s) { svc = s; }
    }

    private final Path home;
    private final Properties cfg = new Properties();
    private final List<Svc> services = new ArrayList<>();
    private final List<Run> runs = new ArrayList<>();
    private volatile boolean stopping;
    private Path logFile;

    Robot(Path home) throws IOException {
        this.home = home.toAbsolutePath().normalize();
        Path pf = this.home.resolve("config/robot.properties");
        if (Files.isRegularFile(pf)) try (var in = Files.newInputStream(pf)) { cfg.load(in); }
        for (String part : cfg.getProperty("services", "games-service:8095,coastal-language-service:8097,language-service:8096,pdf-voice:8089").split(",")) {
            String[] p = part.trim().split(":");
            boolean opt = p.length == 2 && p[1].trim().endsWith("?");                              // V5.0.1: "camel-json-gateway:8098?" = optional service
            if (p.length == 2) services.add(new Svc(p[0].trim(), Integer.parseInt(p[1].trim().replace("?", "")), opt));
        }
        Files.createDirectories(this.home.resolve("logs"));
        logFile = this.home.resolve("logs/robot.log");
    }

    int num(String k, int d) { try { return Integer.parseInt(cfg.getProperty(k, "" + d).trim()); } catch (NumberFormatException e) { return d; } }
    /** V5.4.4 - NEVER-BLOCKING CONSOLE ("DARCL non-responsive", 7 Dec 2026): a click into the black robot window (Windows QuickEdit selection) freezes
     *  every write to that console. The robot's watch loop then hung inside System.out.println - no heartbeat (DARCL Off), no restart of a stopped
     *  service. The console line is now handed to one daemon thread; the log FILE is still written at once. OLD: System.out.println(m); */
    private static final java.util.concurrent.ExecutorService CONSOLE = java.util.concurrent.Executors.newSingleThreadExecutor(r -> { Thread t = new Thread(r, "robot-console"); t.setDaemon(true); return t; });
    static {   // the last lines still reach the window when the robot ends (at most half a second - a frozen window can never hold the exit)
        Runtime.getRuntime().addShutdownHook(new Thread(() -> { CONSOLE.shutdown(); try { CONSOLE.awaitTermination(500, java.util.concurrent.TimeUnit.MILLISECONDS); } catch (InterruptedException ignored) { } }));
    }
    void log(String m) {
        String line = LocalDateTime.now().withNano(0) + "  " + m;
        try { CONSOLE.execute(() -> System.out.println(m)); } catch (RuntimeException ignored) { }
        try { Files.writeString(logFile, line + System.lineSeparator(), StandardOpenOption.CREATE, StandardOpenOption.APPEND); } catch (IOException ignored) { }
    }

    static boolean portOpen(int port) {
        try (Socket s = new Socket()) { s.connect(new InetSocketAddress("127.0.0.1", port), 400); return true; } catch (IOException e) { return false; }
    }

    // ---------- doctor ----------
    List<String> doctor() {
        List<String> problems = new ArrayList<>();
        int need = Integer.getInteger("robot.java", 21);
        if (Runtime.version().feature() < need) problems.add("Java " + need + " or newer is needed; this is Java " + Runtime.version().feature() + ".");
        for (Svc s : services) {
            if (s.optional()) continue;                                                              // V5.0.1: an optional service without its jar is just not started
            if (!Files.isRegularFile(home.resolve(s.jar()))) problems.add("File missing: " + s.jar() + " (the edition folder is incomplete - unzip it again).");
        }
        try { long free = Files.getFileStore(home).getUsableSpace(); if (free < 500L * 1024 * 1024) problems.add("Less than 500 MB free disk space."); } catch (IOException ignored) { }
        if (!Files.isWritable(home)) problems.add("This folder is read-only - move the edition to a normal folder (not a CD or protected folder).");
        return problems;
    }

    // ---------- start / watch ----------
    Process launch(Svc s) throws IOException {
        // V4.4.4.4.5 - LIGHT JVMs: memory caps + one cheap GC + no JMX, so four services do not eat the PC (override with jvm.opts / jvm.opts.<name> in config/robot.properties)
        String defOpts = "-Xms48m -Xmx" + (s.port() == 8089 ? "768m" : "320m") + " -XX:+UseSerialGC -XX:TieredStopAtLevel=1 -XX:MaxMetaspaceSize=192m -Xss512k -Dspring.jmx.enabled=false";
        String opts = cfg.getProperty("jvm.opts." + s.name(), cfg.getProperty("jvm.opts", defOpts)).trim();
        List<String> cmd = new ArrayList<>();
        cmd.add(Path.of(System.getProperty("java.home"), "bin", isWindows() ? "java.exe" : "java").toString());
        if (!opts.isEmpty()) for (String o : opts.split("\\s+")) cmd.add(o);
        cmd.add("-Dserver.port=" + s.port());
        cmd.add("-Ddarcl.home=" + home);                                                         // V5.0.1: the application finds DARCL's heartbeat here (/api/v1/darcl/status)
        cmd.add("-jar"); cmd.add(s.jar());
        ProcessBuilder pb = new ProcessBuilder(cmd);
        pb.directory(home.toFile());
        pb.environment().put("APP_AUTO_OPEN_BROWSER", "false");
        Path out = home.resolve("logs/" + s.name() + ".log");
        pb.redirectErrorStream(true).redirectOutput(ProcessBuilder.Redirect.appendTo(out.toFile()));
        return pb.start();
    }

    /** V4.4.4.4.5 - ZOMBIE REAPER. We hold the lock, so we are the only supervisor: any java process still running this folder's services
     *  (left by an old Maven "spring-boot:run" window, a crashed robot, a closed console) is stale. It is stopped before the fresh start. */
    void reap() {
        String me = String.valueOf(ProcessHandle.current().pid()), h = home.toString().toLowerCase();
        int n = 0;
        for (ProcessHandle ph : (Iterable<ProcessHandle>) ProcessHandle.allProcesses()::iterator) {
            try {
                if (String.valueOf(ph.pid()).equals(me) || !ph.isAlive()) continue;
                String cl = ph.info().commandLine().orElse("").toLowerCase();
                if (!cl.contains("java")) continue;
                boolean ours = cl.contains(h) && (cl.contains("spring-boot:run") || cl.contains("classworlds"));       // Maven launcher of this project
                for (Svc s : services) if (cl.contains("-jar") && cl.contains(s.jar().toLowerCase()) && (cl.contains(h) || cl.contains("-dserver.port=" + s.port()))) ours = true;
                if (!ours) continue;
                ph.descendants().forEach(ProcessHandle::destroyForcibly); ph.destroyForcibly(); n++;
            } catch (RuntimeException ignored) { }
        }
        if (n > 0) { log("Stopped " + n + " stale process(es) left over from an earlier run."); try { Thread.sleep(1500); } catch (InterruptedException e) { Thread.currentThread().interrupt(); } }
    }

    boolean waitUp(Run r, int seconds) throws InterruptedException {
        long end = System.currentTimeMillis() + seconds * 1000L;
        while (System.currentTimeMillis() < end && !stopping) {
            if (portOpen(r.svc.port())) return true;
            if (r.proc != null && !r.proc.isAlive()) return false;
            Thread.sleep(500);
        }
        return false;
    }

    int run() throws Exception {
        List<String> problems = doctor();
        if (!problems.isEmpty()) { problems.forEach(p -> log("PROBLEM: " + p)); return 2; }
        Path lockFile = home.resolve(".robot.lock");
        try (FileChannel ch = FileChannel.open(lockFile, StandardOpenOption.CREATE, StandardOpenOption.WRITE)) {
            FileLock lock = ch.tryLock();
            if (lock == null) { log("The application is already running."); if (!"false".equals(cfg.getProperty("open.browser", "true")) && !"1".equals(System.getenv("ROBOT_NO_BROWSER"))) openBrowser(); return 0; }
            Files.deleteIfExists(home.resolve("robot.stop"));
            reap();
            /* V5.4.4: the reason is written down. When the robot is closed from OUTSIDE (the black window closed, Windows log-off / shutdown, Ctrl+C) every service goes with it
               and nothing says why - the owner found a dead 8089 after a long rest. A requested stop (robot.stop) is already logged by watch(). The "alive" marker stays then,
               so scripts\\Revive.ps1 knows this was NOT a stop on purpose. OLD V5.4.3: Runtime.getRuntime().addShutdownHook(new Thread(this::shutdown)); */
            Runtime.getRuntime().addShutdownHook(new Thread(() -> { if (!stopping) log("The robot is being closed from outside (console window closed, log-off / shutdown, or Ctrl+C) - the services stop with it."); shutdown(); }));
            int timeout = num("start.timeout.seconds", 150);
            for (Svc s : services) {
                if (s.optional() && !Files.isRegularFile(home.resolve(s.jar()))) { log(s.name() + ": not in this folder - skipped (optional)."); continue; }   // V5.0.1
                Run r = new Run(s); runs.add(r);
                if (portOpen(s.port())) { log(s.name() + ": port " + s.port() + " already answers - using it."); continue; }
                log("Starting " + s.name() + " (port " + s.port() + ") ...");
                r.proc = launch(s);
                if (waitUp(r, timeout)) log(s.name() + " is ready."); else { log(s.name() + " did not become ready - see logs/" + s.name() + ".log. The robot keeps trying."); }
            }
            Svc main = services.get(services.size() - 1);
            log("READY: http://localhost:" + main.port());
            if (!"false".equals(cfg.getProperty("open.browser", "true")) && !"1".equals(System.getenv("ROBOT_NO_BROWSER"))) openBrowser();   // V5.4.4: ROBOT_NO_BROWSER=1 (the revive task) never pops a window
            watch();
            lock.release();
        }
        return 0;
    }

    /** V5.4.4 - DARCL IS NOT COMATOSE ANY MORE (owner, 7 Dec 2026: "DARCL is online but comatose"). Until now the robot only noticed a service that DIED. A service that is
     *  alive but frozen (port open, nothing answers - a stuck JVM, a paused process after a Windows sleep) looked "UP" for ever. Now every {probe.interval.seconds} (15) the robot
     *  asks each listening service a tiny HTTP question (probe.path, default "/", any answer counts) on a helper thread - the watch loop itself is never blocked. A service that
     *  listens but does not answer {hung.restart.probes} (6, about 90 s) times in a row is restarted by the robot (the normal crash accounting then applies). Connection refused is
     *  NOT "hung" (that is a crash - handled as before). After a Windows sleep (the loop was not running for 30 s+) the counters start again - a sleeping PC is not a sick service. */
    private final Deque<String> actions = new ArrayDeque<>();
    private long lastProbe, lastLoop = System.currentTimeMillis();
    private static final java.util.concurrent.ExecutorService PROBES = java.util.concurrent.Executors.newCachedThreadPool(r -> { Thread t = new Thread(r, "robot-probe"); t.setDaemon(true); return t; });

    void act(String m) { log("DARCL: " + m); synchronized (actions) { actions.addLast(LocalDateTime.now().withNano(0) + " " + m); while (actions.size() > 5) actions.removeFirst(); } }

    /** one HTTP knock. 1 = answered (any status), 0 = nothing listening / closed at once (not "hung"), -1 = listening but no answer within the limit (hung) */
    static int knock(int port, String path, int readMs) {
        try {
            HttpURLConnection c = (HttpURLConnection) URI.create("http://127.0.0.1:" + port + path).toURL().openConnection();
            c.setConnectTimeout(1500); c.setReadTimeout(readMs); c.setInstanceFollowRedirects(false); c.setRequestProperty("Connection", "close");
            try { c.getResponseCode(); return 1; } finally { c.disconnect(); }
        } catch (SocketTimeoutException e) {
            return e.getMessage() != null && e.getMessage().toLowerCase(Locale.ROOT).contains("connect") ? 0 : -1;
        } catch (IOException e) { return 0; }
    }

    void probe() {
        String path = cfg.getProperty("probe.path", "/").trim();
        if (path.isEmpty()) return;                                                                  // probe.path= (empty) switches the watching of answers off
        long now = System.currentTimeMillis();
        if (now - lastProbe < num("probe.interval.seconds", 15) * 1000L) return;
        lastProbe = now;
        int readMs = num("probe.timeout.ms", 4000);
        for (Run r : runs) {
            if (r.probing || r.failed || !portOpen(r.svc.port())) { if (!portOpen(r.svc.port())) r.hung = 0; continue; }
            r.probing = true;
            PROBES.execute(() -> {
                try {
                    long t0 = System.currentTimeMillis(); int k = knock(r.svc.port(), path, readMs);
                    if (k == 1) { r.hung = 0; r.ms = System.currentTimeMillis() - t0; }
                    else if (k == -1) { r.hung++; r.ms = -1; }
                    else r.hung = 0;
                } finally { r.probing = false; }
            });
        }
    }

    void watch() throws InterruptedException {
        int max = num("max.restarts", 5), window = num("restart.window.seconds", 300) * 1000;
        int hungMax = num("hung.restart.probes", 6);
        while (!stopping) {
            long loopNow = System.currentTimeMillis();
            if (loopNow - lastLoop > 30_000) { act("the PC woke up from sleep (" + (loopNow - lastLoop) / 1000 + " s) - checking every service again"); for (Run r : runs) r.hung = 0; lastProbe = 0; }
            lastLoop = loopNow;
            heartbeat();                                                                          // V5.0.1: DARCL On (see heartbeat())
            probe();                                                                              // V5.4.4: who is listening but not answering? (helper threads - never blocks this loop)
            for (Run r : runs) {
                if (r.proc != null && r.proc.isAlive() && r.hung >= hungMax) {
                    act(r.svc.name() + " listens on port " + r.svc.port() + " but has not answered for " + r.hung + " checks - restarting it");
                    r.hung = 0; r.proc.descendants().forEach(ProcessHandle::destroyForcibly); r.proc.destroyForcibly();   // the crash branch below starts it again
                } else if (r.proc == null && r.hung >= hungMax) { act(r.svc.name() + " (not started by DARCL) has not answered for " + r.hung + " checks"); r.hung = 0; }
            }
            if (Files.exists(home.resolve("robot.stop"))) { log("Stop requested."); try { Files.deleteIfExists(home.resolve("logs/darcl.alive")); } catch (IOException ignored) { } break; }   // V5.4.4: a stop ON PURPOSE removes the "alive" marker - scripts\Revive.ps1 then leaves everything stopped
            for (Run r : runs) {
                /* V5.4.4 (owner, 7 Dec 2026: "until the user says stop, Camel must be on and listening"): "gave up" is no longer for ever. A service that kept stopping is left alone for
                   retry.pause.minutes (5), then started again with a clean slate - and so on until the user stops the application. OLD: r.failed stayed true until the robot was restarted. */
                if (r.failed && r.proc != null && r.retryAt > 0 && System.currentTimeMillis() >= r.retryAt && !r.proc.isAlive()) {
                    r.failed = false; r.retryAt = 0; r.crashes.clear();
                    act(r.svc.name() + " is started again (it had stopped too often; the robot tries again every " + num("retry.pause.minutes", 5) + " min until you stop the application)");
                    try { r.proc = launch(r.svc); } catch (IOException e) { r.failed = true; r.retryAt = System.currentTimeMillis() + num("retry.pause.minutes", 5) * 60_000L; }
                    continue;
                }
                if (r.proc == null || r.failed || r.proc.isAlive()) continue;
                long now = System.currentTimeMillis();
                r.crashes.addLast(now);
                while (!r.crashes.isEmpty() && now - r.crashes.peekFirst() > window) r.crashes.removeFirst();
                if (r.crashes.size() > max) { r.failed = true; r.retryAt = now + num("retry.pause.minutes", 5) * 60_000L; log(r.svc.name() + " keeps stopping (" + max + " times) - paused, the robot tries it again in " + num("retry.pause.minutes", 5) + " min. Read logs/" + r.svc.name() + ".log."); continue; }
                log(r.svc.name() + " stopped (exit " + r.proc.exitValue() + ") - restarting in " + (2 * r.crashes.size()) + " s.");
                try { Thread.sleep(2000L * r.crashes.size()); r.proc = launch(r.svc); } catch (IOException e) { log("Could not restart " + r.svc.name() + ": " + e.getMessage()); r.failed = true; }
            }
            Thread.sleep(1500);
        }
        shutdown();
        try { Files.deleteIfExists(home.resolve("robot.stop")); } catch (IOException ignored) { }
    }

    /** V5.0.1 - DARCL HEARTBEAT: logs/darcl.heartbeat is rewritten about every 5 s with the state of each service. The application's
     *  /api/v1/darcl/status reads it: younger than 20 s = "DARCL On". Deleted when the robot stops, so the chip turns "Off" at once. */
    private long lastBeat;
    void heartbeat() {
        long now = System.currentTimeMillis(); if (now - lastBeat < 4500) return; lastBeat = now;      // every ~5 s is plenty (fresh = younger than 20 s)
        StringBuilder b = new StringBuilder("robot=DARCL\npid=" + ProcessHandle.current().pid() + "\ntime=" + LocalDateTime.now().withNano(0) + "\n");
        for (Run r : runs) b.append("service=").append(r.svc.name()).append(':').append(r.svc.port()).append(':')
                .append(r.failed ? "GAVE_UP" : portOpen(r.svc.port()) ? (r.hung >= 2 ? "HUNG" : "UP") : r.proc != null && r.proc.isAlive() ? "STARTING" : "DOWN").append('\n');
        synchronized (actions) { for (String a : actions) b.append("action=").append(a).append('\n'); }       // V5.4.4: what DARCL did lately (the status answer shows it)
        try { Files.writeString(home.resolve("logs/darcl.heartbeat"), b.toString()); } catch (IOException ignored) { }
        /* V5.4.4: "the application is meant to be running" - written with every beat, removed ONLY by a stop on purpose (see watch()). If the robot is killed from outside,
           the marker stays; scripts\Revive.ps1 (a user Task Scheduler task, every 5 min) sees: marker + nothing listening on 8089 + no robot -> starts the robot again, no new window. */
        try { Files.writeString(home.resolve("logs/darcl.alive"), LocalDateTime.now().withNano(0).toString()); } catch (IOException ignored) { }
    }

    void shutdown() {
        if (stopping && runs.stream().noneMatch(r -> r.proc != null && r.proc.isAlive())) return;
        stopping = true;
        for (int i = runs.size() - 1; i >= 0; i--) { Process p = runs.get(i).proc; if (p != null && p.isAlive()) { p.descendants().forEach(ProcessHandle::destroy); p.destroy(); } }
        long end = System.currentTimeMillis() + 8000;
        for (Run r : runs) {
            Process p = r.proc; if (p == null) continue;
            try { p.waitFor(Math.max(1, end - System.currentTimeMillis()), java.util.concurrent.TimeUnit.MILLISECONDS); } catch (InterruptedException ignored) { }
            if (p.isAlive()) { p.descendants().forEach(ProcessHandle::destroyForcibly); p.destroyForcibly(); }
        }
        try { Files.deleteIfExists(home.resolve("logs/darcl.heartbeat")); } catch (IOException ignored) { }   // V5.0.1: DARCL Off at once
        log("Everything stopped.");
    }

    // ---------- browser (Microsoft Edge only) ----------
    static boolean isWindows() { return System.getProperty("os.name", "").toLowerCase(Locale.ROOT).contains("win"); }
    /* V5.2.6 - ONE EDGE WINDOW: starting the robot while the application already runs (or re-running a .bat) opened ANOTHER Edge window with /?studio=1.
       If an Edge process that uses this application's own profile already exists, nothing new is opened. Windows only; any doubt = open as before. */
    boolean edgeWindowOpen() {
        if (!isWindows()) return false;
        try {
            Process p = new ProcessBuilder("powershell", "-NoProfile", "-NonInteractive", "-Command",
                    "if (Get-CimInstance Win32_Process -Filter \"Name='msedge.exe'\" | Where-Object { $_.CommandLine -like '*PdfVoiceAndGames*' -and $_.CommandLine -notlike '*--type=*' }) { 'yes' }").redirectErrorStream(true).start();
            String out = new String(p.getInputStream().readAllBytes(), java.nio.charset.StandardCharsets.UTF_8);
            if (!p.waitFor(8, java.util.concurrent.TimeUnit.SECONDS)) { p.destroyForcibly(); return false; }
            return out.contains("yes");
        } catch (Exception e) { return false; }
    }
    /* V5.3 - ONLY ONE TAB: Run_All.bat -> robot opened http://localhost:8089/?studio=1 and Edge ALSO restored the tab of the last run (same profile),
       so two tabs stood side by side and one said "already open in another tab". Application_run.bat already cleared the last session (V4.4.4.3); the robot did not.
       Called only when the application's Edge window is NOT open, so Edge is not using these files. Models, cookies and sign-ins are not touched. */
    static void clearLastSession(String profile) {
        try {
            Path def = Path.of(profile, "Default");
            Path sessions = def.resolve("Sessions");
            if (Files.isDirectory(sessions)) {
                try (var s = Files.walk(sessions)) { s.sorted(java.util.Comparator.reverseOrder()).forEach(p -> { try { Files.deleteIfExists(p); } catch (IOException ignored) { } }); }
            }
            for (String f : new String[] { "Current Session", "Current Tabs", "Last Session", "Last Tabs" }) Files.deleteIfExists(def.resolve(f));
        } catch (Exception ignored) { /* never in the way of opening the window */ }
    }
    void openBrowser() {
        if (edgeWindowOpen()) { log("The application window is already open in Microsoft Edge - not opening a second one."); return; }
        String url = "http://localhost:" + services.get(services.size() - 1).port() + cfg.getProperty("open.path", System.getenv().getOrDefault("ROBOT_OPEN_PATH", ""));   // e.g. /?studio=1 (Run_All.bat)
        String os = System.getProperty("os.name", "").toLowerCase(Locale.ROOT);
        try {
            if (isWindows()) {
                String profile = System.getenv("LOCALAPPDATA") + "\\PdfVoiceAndGames\\edge-profile";
                // Changes only for the language-model folder (V5.0.2): Run_All.bat / Application_run.bat pass the models folder in PDFVOICE_PROFILE_DIR (or profile.dir in config/robot.properties); the line above stays the fallback.
                String pd = System.getenv("PDFVOICE_PROFILE_DIR"); if (pd == null || pd.isBlank()) pd = cfg.getProperty("profile.dir", "");
                if (pd != null && !pd.isBlank()) profile = pd.trim();
                clearLastSession(profile);                                                                   // V5.3: ONE TAB - Edge must not bring back the tab of the last run beside the new one
                // V5.0.3: the same Edge flags as Application_run.bat - no "Welcome to Microsoft Edge" tab, no restore bubble, voices may start without a click
                new ProcessBuilder("cmd", "/c", "start", "\"\"", "msedge", "--user-data-dir=" + profile, "--no-first-run", "--no-default-browser-check",
                        "--disable-session-crashed-bubble", "--hide-crash-restore-bubble", "--start-maximized", "--autoplay-policy=no-user-gesture-required", "--new-window", url).start();
            } else if (os.contains("mac")) {
                new ProcessBuilder("open", "-a", "Microsoft Edge", url).start();
            } else {
                String edge = onPath("microsoft-edge") ? "microsoft-edge" : onPath("microsoft-edge-stable") ? "microsoft-edge-stable" : null;
                if (edge == null) { log("Microsoft Edge was not found. Install it from https://www.microsoft.com/edge and open " + url); return; }
                new ProcessBuilder(edge, "--user-data-dir=" + System.getProperty("user.home") + "/.pdfvoice/edge-profile", url).start();
            }
        } catch (IOException e) { log("Could not open Microsoft Edge automatically. Open " + url + " yourself."); }
    }
    static boolean onPath(String exe) {
        for (String d : System.getenv().getOrDefault("PATH", "").split(java.io.File.pathSeparator)) if (!d.isEmpty() && Files.isExecutable(Path.of(d, exe))) return true;
        return false;
    }

    public static void main(String[] args) throws Exception {
        Robot r = new Robot(Path.of(System.getProperty("robot.home", ".")));
        String cmd = args.length == 0 ? "run" : args[0];
        switch (cmd) {
            case "stop" -> {
                Files.deleteIfExists(r.home.resolve("logs/darcl.alive"));            // V5.4.4: stopped ON PURPOSE - removed first, so even a dead / frozen robot is never revived against the user's wish
                Files.writeString(r.home.resolve("robot.stop"), "stop");
                for (int i = 0; i < 30 && Files.exists(r.home.resolve("robot.stop")); i++) Thread.sleep(1000);
                System.out.println(Files.exists(r.home.resolve("robot.stop")) ? "No running robot answered." : "Stopped.");
                Files.deleteIfExists(r.home.resolve("robot.stop"));
            }
            case "doctor" -> { List<String> p = r.doctor(); System.out.println(p.isEmpty() ? "All checks passed." : String.join(System.lineSeparator(), p)); System.exit(p.isEmpty() ? 0 : 2); }
            default -> System.exit(r.run());
        }
    }
}
