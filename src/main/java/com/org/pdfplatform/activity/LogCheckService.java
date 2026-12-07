package com.org.pdfplatform.activity;

import jakarta.annotation.PreDestroy;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.io.InputStream;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Properties;
import java.util.Set;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * V5.4 - NEW (its own service, its own controller {@link LogCheckController}). LOG CHECK for the Admin and the developer.
 * Owner, 4 Dec 2026: "a separate link to the logging check (failures at a client's PC) and the logger screen to share by e-mail offline" -
 * "it must contain EVERY single microservice running in the background of this application; nothing should be hidden".
 * <p>
 * It READS every log the application family writes and never writes to any of them (the reader, voices and translations are never touched):
 * <ul>
 *   <li>the page's activity log - {@code logs/activity-DATE.log} ({@link ActivityLogService});</li>
 *   <li>every service the DARCL robot starts - {@code <edition>/logs/<service>.log} (games, coastal, language, the Camel services, the main application)
 *       and {@code robot.log} (DARCL itself);</li>
 *   <li>Edition Studio and Cosmos - {@code logs/edition-studio.log}, {@code logs/cosmos-service.log} (Run_All.bat / Start_Cosmos.bat write them since V5.4);</li>
 *   <li>the build / test / vault / hook / prerequisite scripts - {@code logs/junit-*.log} and {@code %LOCALAPPDATA%\PdfVoiceAndGames\*.log},
 *       {@code %ProgramData%\PdfVoiceAndGames\*.log}.</li>
 * </ul>
 * A service the robot is configured to start but that has NO log yet is listed too ("no log yet"), so nothing can hide by not writing.
 * Non-blocking: every call returns a CompletableFuture; the file work runs on one worker thread; the filtering is Stream pipelines.
 */
@Service
public class LogCheckService {

    /** a failure line: the page's ERROR / WARN entries, Java / Spring / script failures, HTTP 4xx / 5xx answers */
    static final Pattern FAILURE = Pattern.compile("\\|\\s*(ERROR|WARN)\\s*\\||\\bERROR\\b|\\bWARN(ING)?\\b|\\bSEVERE\\b|Exception|\\bFAILED\\b|\\bfailed\\b|-> [45]\\d\\d|"
            + "not running|timed out|\\bTIMEOUT\\b|did not become ready|keeps stopping|gave up|Caused by:", Pattern.CASE_INSENSITIVE);
    static final Pattern ERROR = Pattern.compile("\\|\\s*ERROR\\s*\\||\\bERROR\\b|\\bSEVERE\\b|Exception|-> 5\\d\\d|keeps stopping|gave up", Pattern.CASE_INSENSITIVE);
    /** a stack-trace / continuation line that belongs to the failure above it */
    static final Pattern CONTINUATION = Pattern.compile("^\\s+at |^\\s+\\.\\.\\. \\d+ more|^Caused by:|^\\s+Caused by:");
    /** the day of a line: 2026-12-04 13:21 / 2026-12-04T13:21 (Spring, robot, page) or 04/12/2026 13:21 (the PowerShell scripts) */
    static final Pattern ISO_DAY = Pattern.compile("^\\[?(\\d{4})-(\\d{2})-(\\d{2})[T ]");
    static final Pattern DMY_DAY = Pattern.compile("^\\[?(\\d{2})/(\\d{2})/(\\d{4}) ");
    private static final DateTimeFormatter STAMP = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");
    private static final int MAX_FILE_BYTES = 40 * 1024 * 1024;          // a runaway log is read from its last 40 MB only
    private static final int MAX_LINES = 20000;

    /** the services that are not started by the robot, with their port (so their running state is shown even before they write a line) */
    private static final Map<String, Integer> OTHER_PORTS = Map.of("edition-studio", 8100, "cosmos-service", 8106, "robot", -1);

    private final Path ownFolder;
    private final String version;
    private final String darclHome;
    private final String extraFolders;
    private final ExecutorService worker = Executors.newSingleThreadExecutor(r -> { Thread t = new Thread(r, "log-check"); t.setDaemon(true); return t; });

    public LogCheckService(@Value("${activity.log.folder:logs}") String folder, @Value("${app.version:5.4}") String version,
                           @Value("${darcl.home:}") String darclHome, @Value("${logcheck.extra-folders:}") String extraFolders) {
        this.ownFolder = Path.of(folder);
        this.version = version;
        this.darclHome = darclHome;
        this.extraFolders = extraFolders;
    }

    // ------------------------------------------------------------------ where the logs are

    /** every folder that may hold a log of this application family (existing ones only, each once) */
    List<Path> folders() {
        Set<Path> s = new LinkedHashSet<>();
        add(s, ownFolder);
        if (!darclHome.isBlank()) {
            Path h = Path.of(darclHome);
            add(s, h.resolve("logs"));
            if (h.getParent() != null && h.getParent().getParent() != null) add(s, h.getParent().getParent().resolve("logs"));   // dist\PDF_Voice_general -> the project folder
        }
        Path cwd = Path.of("").toAbsolutePath();
        if (cwd.getParent() != null && cwd.getParent().getParent() != null) add(s, cwd.getParent().getParent().resolve("logs"));
        add(s, cwd.resolve("logs"));
        env("LOCALAPPDATA").ifPresentOrElse(a -> add(s, Path.of(a, "PdfVoiceAndGames")), () -> add(s, Path.of(System.getProperty("user.home"), ".pdfvoice")));
        env("ProgramData").ifPresent(a -> add(s, Path.of(a, "PdfVoiceAndGames")));
        for (String f : extraFolders.split("[;,]")) if (!f.isBlank()) add(s, Path.of(f.trim()));
        return new ArrayList<>(s);
    }

    private static void add(Set<Path> s, Path p) { try { if (Files.isDirectory(p)) s.add(p.toRealPath()); } catch (IOException ignored) { } }

    /** every log file in those folders: name of the source -> file (the newest file wins when two folders have the same name) */
    Map<String, Path> logFiles() {
        Map<String, Path> m = new LinkedHashMap<>();
        for (Path f : folders()) {
            try (Stream<Path> s = Files.list(f)) {
                s.filter(Files::isRegularFile).filter(p -> { String n = p.getFileName().toString().toLowerCase(); return n.endsWith(".log") || n.equals("junit-summary.txt"); })
                 .filter(p -> !p.getFileName().toString().matches("activity-\\d{4}-\\d{2}-\\d{2}\\.log"))      // the page log is one source of its own (per day)
                 .forEach(p -> {
                     String name = p.getFileName().toString().replaceAll("\\.(log|txt)$", "");
                     Path old = m.get(name);
                     if (old == null || modified(p) > modified(old)) m.put(name, p);
                 });
            } catch (IOException ignored) { }
        }
        return m;
    }

    /** the services the DARCL robot is set to start (config/robot.properties of the edition), name -> port */
    Map<String, Integer> robotServices() {
        Map<String, Integer> m = new LinkedHashMap<>();
        List<Path> cfgs = new ArrayList<>();
        if (!darclHome.isBlank()) cfgs.add(Path.of(darclHome, "config", "robot.properties"));
        cfgs.add(Path.of("config", "robot.properties"));
        for (Path c : cfgs) {
            if (!Files.isRegularFile(c)) continue;
            Properties p = new Properties();
            try (InputStream in = Files.newInputStream(c)) { p.load(in); } catch (IOException e) { continue; }
            for (String part : p.getProperty("services", "").split(",")) {
                String[] x = part.trim().split(":");
                if (x.length == 2) try { m.putIfAbsent(x[0].trim(), Integer.parseInt(x[1].trim().replace("?", ""))); } catch (NumberFormatException ignored) { }
            }
            if (!m.isEmpty()) break;
        }
        if (m.isEmpty()) { m.put("games-service", 8095); m.put("coastal-language-service", 8097); m.put("language-service", 8096); m.put("pdf-voice", 8089); }
        return m;
    }

    // ------------------------------------------------------------------ the API

    /** Every source (each microservice, DARCL, Studio, Cosmos, scripts, the page) with its state and its counts for {@code day}. */
    public CompletableFuture<List<Map<String, Object>>> sources(LocalDate day) {
        return CompletableFuture.supplyAsync(() -> {
            Map<String, Path> files = logFiles();
            Map<String, Integer> ports = new LinkedHashMap<>(robotServices());
            OTHER_PORTS.forEach(ports::putIfAbsent);
            List<Map<String, Object>> out = new ArrayList<>();
            out.add(describe("page (8089 screen)", 8089, pageLog(day), day, "what the person did and what the page answered"));
            ports.forEach((name, port) -> out.add(describe(name, port, files.get(name), day, kind(name))));
            files.forEach((name, f) -> { if (!ports.containsKey(name)) out.add(describe(name, -1, f, day, kind(name))); });   // script logs and anything new
            return out;
        }, worker);
    }

    /** One day: {@code source} = "all" (every source, one section each) or one source's name; failures only or every line. Newest LAST. */
    public CompletableFuture<String> view(LocalDate day, String source, boolean failuresOnly, int max) {
        return CompletableFuture.supplyAsync(() -> {
            int keep = Math.max(1, Math.min(max, MAX_LINES));
            StringBuilder b = new StringBuilder();
            for (Map.Entry<String, List<String>> e : dayLines(day, source).entrySet()) {
                List<String> lines = failuresOnly ? failures(e.getValue()) : e.getValue();
                if (failuresOnly && lines.isEmpty()) continue;
                b.append("==== ").append(e.getKey()).append(" (").append(lines.size()).append(failuresOnly ? " failure lines" : " lines").append(") ====\n");
                lines.stream().skip(Math.max(0, lines.size() - keep)).forEach(l -> b.append(l).append('\n'));
                b.append('\n');
            }
            return b.length() == 0 ? (failuresOnly ? "No failures on " + day + " in any service." : "Nothing was written on " + day + ".") : b.toString();
        }, worker);
    }

    /** The days that have any log line (newest first, at most 60). */
    public CompletableFuture<List<String>> days() {
        return CompletableFuture.supplyAsync(() -> {
            Set<String> d = new LinkedHashSet<>();
            for (Path f : folders()) {
                try (Stream<Path> s = Files.list(f)) {
                    s.map(p -> p.getFileName().toString()).filter(n -> n.matches("activity-\\d{4}-\\d{2}-\\d{2}\\.log")).forEach(n -> d.add(n.substring(9, 19)));
                } catch (IOException ignored) { }
            }
            logFiles().values().forEach(p -> d.add(LocalDate.ofInstant(Instant.ofEpochMilli(modified(p)), ZoneId.systemDefault()).toString()));
            d.add(LocalDate.now().toString());
            return d.stream().sorted(Comparator.reverseOrder()).limit(60).collect(Collectors.toList());
        }, worker);
    }

    /** The report to attach to an e-mail (works offline): PC, versions, every source with its state, the failures of every source, then every line of the day. */
    public CompletableFuture<String> report(LocalDate day) {
        return sources(day).thenApplyAsync(src -> {
            Map<String, List<String>> all = dayLines(day, "all");
            long fails = all.values().stream().mapToLong(l -> failures(l).size()).sum();
            String nl = "\r\n";                                                     // opens cleanly in Notepad on the oldest Windows
            StringBuilder b = new StringBuilder();
            b.append("WebNine Technology - PDF/JSON to Voice Translator - LOG REPORT").append(nl)
             .append("==============================================================").append(nl)
             .append("Day of the log : ").append(day).append(nl)
             .append("Report made    : ").append(LocalDateTime.now().format(STAMP)).append(nl)
             .append("Version        : ").append(version).append(nl)
             .append("Computer       : ").append(env("COMPUTERNAME").orElse(env("HOSTNAME").orElse("unknown"))).append("  (user ").append(env("USERNAME").orElse(env("USER").orElse("?"))).append(")").append(nl)
             .append("Windows / OS   : ").append(System.getProperty("os.name")).append(' ').append(System.getProperty("os.version")).append(" (").append(System.getProperty("os.arch")).append(")").append(nl)
             .append("Java           : ").append(System.getProperty("java.version")).append(nl)
             .append("Failure lines  : ").append(fails).append(nl).append(nl)
             .append("---- 1. EVERY SERVICE / SOURCE ----").append(nl);
            src.forEach(m -> b.append(String.format("%-28s %-6s %-12s lines %-6s failures %-5s errors %-5s %s",
                    m.get("name"), m.get("port") instanceof Integer p && p > 0 ? p : "", m.get("state"), m.get("lines"), m.get("failures"), m.get("errors"), m.get("file"))).append(nl));
            b.append(nl).append("---- 2. FAILURES AND WARNINGS, PER SOURCE ----").append(nl);
            if (fails == 0) b.append("(none - nothing failed on this day)").append(nl);
            all.forEach((name, lines) -> { List<String> f = failures(lines); if (!f.isEmpty()) { b.append("== ").append(name).append(" (").append(f.size()).append(") ==").append(nl); f.forEach(l -> b.append(l).append(nl)); } });
            b.append(nl).append("---- 3. EVERY LINE OF THE DAY, PER SOURCE (oldest first) ----").append(nl);
            all.forEach((name, lines) -> { b.append("== ").append(name).append(" (").append(lines.size()).append(" lines) ==").append(nl); lines.forEach(l -> b.append(l).append(nl)); });
            b.append(nl).append("-- end of report --").append(nl);
            return b.toString();
        }, worker);
    }

    /** "WebNine_Log_<computer>_<day>.txt" - letters, digits, - and _ only (a safe Windows file name) */
    String fileName(LocalDate day) {
        String pc = env("COMPUTERNAME").orElse(env("HOSTNAME").orElse("PC")).replaceAll("[^A-Za-z0-9-]", "");
        return "WebNine_Log_" + (pc.isEmpty() ? "PC" : pc) + "_" + day + ".txt";
    }

    // ------------------------------------------------------------------ helpers

    Path pageLog(LocalDate day) {
        for (Path f : folders()) { Path p = f.resolve("activity-" + day + ".log"); if (Files.isRegularFile(p)) return p; }
        return null;
    }

    /** the lines of {@code day} of every source (or of one), source name -> lines in file order */
    Map<String, List<String>> dayLines(LocalDate day, String source) {
        Map<String, List<String>> m = new LinkedHashMap<>();
        boolean all = source == null || source.isBlank() || "all".equalsIgnoreCase(source);
        if (all || source.startsWith("page")) { Path p = pageLog(day); if (p != null) m.put("page (8089 screen)", read(p)); }
        logFiles().forEach((name, f) -> { if (all || name.equals(source)) { List<String> l = linesOfDay(f, day); if (!l.isEmpty()) m.put(name, l); } });
        return m;
    }

    /** the lines of a log written on {@code day}: a line without a date of its own (a stack trace) belongs to the dated line above it */
    static List<String> linesOfDay(Path f, LocalDate day) {
        List<String> lines = read(f);
        boolean anyDate = lines.stream().limit(400).anyMatch(l -> dayOf(l) != null);
        if (!anyDate) {                                                                         // a log without dates: the day it was last written
            return LocalDate.ofInstant(Instant.ofEpochMilli(modified(f)), ZoneId.systemDefault()).equals(day) ? lines : List.of();
        }
        List<String> out = new ArrayList<>();
        LocalDate cur = null;
        for (String l : lines) { LocalDate d = dayOf(l); if (d != null) cur = d; if (day.equals(cur)) out.add(l); }
        return out;
    }

    static LocalDate dayOf(String l) {
        try {
            Matcher a = ISO_DAY.matcher(l); if (a.find()) return LocalDate.of(Integer.parseInt(a.group(1)), Integer.parseInt(a.group(2)), Integer.parseInt(a.group(3)));
            Matcher b = DMY_DAY.matcher(l); if (b.find()) return LocalDate.of(Integer.parseInt(b.group(3)), Integer.parseInt(b.group(2)), Integer.parseInt(b.group(1)));
        } catch (RuntimeException ignored) { }
        return null;
    }

    /** the failure lines, each with the stack-trace lines that follow it (at most 25) */
    static List<String> failures(List<String> lines) {
        List<String> out = new ArrayList<>();
        int follow = 0;
        for (String l : lines) {
            if (FAILURE.matcher(l).find()) { out.add(clip(l)); follow = 25; }
            else if (follow > 0 && CONTINUATION.matcher(l).find()) { out.add(clip(l)); follow--; }
            else follow = 0;
        }
        return out;
    }

    private Map<String, Object> describe(String name, int port, Path f, LocalDate day, String what) {
        Map<String, Object> m = new LinkedHashMap<>();
        List<String> l = f == null ? List.of() : name.startsWith("page") ? read(f) : linesOfDay(f, day);
        List<String> fl = failures(l);
        String state = port > 0 ? (portOpen(port) ? "running" : f == null ? "not started" : "stopped") : f == null ? "no log yet" : "log only";
        if ("robot".equals(name) && f != null) {                                                // DARCL has no port: its heartbeat file (rewritten every ~5 s) tells
            Path hb = f.resolveSibling("darcl.heartbeat");
            state = Files.isRegularFile(hb) && System.currentTimeMillis() - modified(hb) < 30_000 ? "running" : "stopped";
        }
        m.put("name", name); m.put("port", port); m.put("state", state); m.put("what", what);
        m.put("lines", l.size()); m.put("failures", fl.size()); m.put("errors", fl.stream().filter(x -> ERROR.matcher(x).find()).count());
        m.put("file", f == null ? "(no log yet)" : f.toString());
        m.put("lastWrite", f == null ? "" : LocalDateTime.ofInstant(Instant.ofEpochMilli(modified(f)), ZoneId.systemDefault()).format(STAMP));
        m.put("sizeKb", f == null ? 0 : (size(f) + 1023) / 1024);
        return m;
    }

    static String kind(String n) {
        String s = n.toLowerCase();
        if (s.equals("robot")) return "DARCL robot - starts and watches every service";
        if (s.equals("pdf-voice")) return "the main application (port 8089) - server side";
        if (s.startsWith("camel-")) return "Camel microservice";
        if (s.contains("games")) return "games microservice";
        if (s.contains("coastal")) return "coastal language hub (Tulu, Konkani, Sanskrit ... online translators)";
        if (s.contains("language-service")) return "dictionary / OCR language service";
        if (s.contains("studio")) return "Edition Studio (Admin)";
        if (s.contains("cosmos")) return "Cosmos pass-time";
        if (s.contains("vault")) return "offline vault script (language models, libraries)";
        if (s.contains("hooks")) return "start / stop hook scripts";
        if (s.contains("junit")) return "automatic JUnit runs";
        if (s.contains("prereq")) return "prerequisite installer (Java, Node, Edge ...)";
        return "log file";
    }

    static boolean portOpen(int port) {
        try (Socket s = new Socket()) { s.connect(new InetSocketAddress("127.0.0.1", port), 250); return true; } catch (IOException e) { return false; }
    }

    static List<String> read(Path f) {
        try {
            if (f == null || !Files.isRegularFile(f)) return List.of();
            byte[] all;
            long n = Files.size(f);
            if (n > MAX_FILE_BYTES) {
                try (var ch = Files.newByteChannel(f)) { ch.position(n - MAX_FILE_BYTES); var buf = java.nio.ByteBuffer.allocate(MAX_FILE_BYTES); while (buf.hasRemaining() && ch.read(buf) > 0) { } all = buf.array(); }
            } else all = Files.readAllBytes(f);
            String t = new String(all, StandardCharsets.UTF_8);
            if (t.indexOf('�') >= 0) t = new String(all, StandardCharsets.ISO_8859_1);      // a script log in the Windows code page
            return t.lines().map(LogCheckService::clean).collect(Collectors.toList());
        } catch (IOException e) {
            return List.of();
        }
    }

    static String clean(String l) { return l.replace("﻿", "").replaceAll("[\\p{Cntrl}&&[^\\t]]+", " "); }
    static String clip(String l) { String one = clean(l).trim(); return one.length() > 800 ? one.substring(0, 800) + "..." : one; }
    static long modified(Path p) { try { return Files.getLastModifiedTime(p).toMillis(); } catch (IOException e) { return 0L; } }
    static long size(Path p) { try { return Files.size(p); } catch (IOException e) { return 0L; } }
    private static java.util.Optional<String> env(String k) { String v = System.getenv(k); return v == null || v.isBlank() ? java.util.Optional.empty() : java.util.Optional.of(v); }

    @PreDestroy
    void close() { worker.shutdown(); }
}
