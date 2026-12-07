package com.org.pdfplatform.activity;

import jakarta.annotation.PreDestroy;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.stream.Collectors;

/**
 * V5.3.1 - NEW (its own service, its own endpoint {@code /api/v1/activity}). Writes every internal activity the page reports - what the child did (input), what the application
 * answered (result) and what it did by itself (action), from the Messages window and the Entertainment / Games buttons - into {@code logs/activity-yyyy-MM-dd.log}, one line each.
 * Non-blocking (the DARCL robot way): {@link #write(List)} returns a CompletableFuture and the file work runs on ONE dedicated worker thread, so a slow disk never
 * holds a web thread or the 8089 page. The lines are built with a Stream pipeline (no hand loops) and are cleaned (control characters removed, length limited) before they
 * are written. Old files are never touched; the folder is created when missing. Switch off with {@code activity.log.enabled=false}.
 */
@Service
public class ActivityLogService {

    static final int MAX_LINES_PER_CALL = 200;
    static final int MAX_TEXT = 400;
    private static final DateTimeFormatter STAMP = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");

    private final Path folder;
    private final boolean enabled;
    private final ExecutorService worker = Executors.newSingleThreadExecutor(r -> {
        Thread t = new Thread(r, "activity-log");
        t.setDaemon(true);
        return t;
    });

    @Autowired
    public ActivityLogService(@Value("${activity.log.folder:logs}") String folder, @Value("${activity.log.enabled:true}") boolean enabled) {
        this.folder = Path.of(folder);
        this.enabled = enabled;
    }

    /** Appends the entries; completes with the number of lines written (0 when switched off or on a disk problem - logging never breaks the page). */
    public CompletableFuture<Integer> write(List<Map<String, Object>> entries) {
        if (!enabled || entries == null || entries.isEmpty()) { return CompletableFuture.completedFuture(0); }
        List<String> lines = entries.stream().limit(MAX_LINES_PER_CALL).map(ActivityLogService::line).collect(Collectors.toList());
        return CompletableFuture.supplyAsync(() -> {
            try {
                Files.createDirectories(folder);
                Files.write(fileOf(LocalDate.now()), lines, StandardCharsets.UTF_8, StandardOpenOption.CREATE, StandardOpenOption.APPEND);
                return lines.size();
            } catch (IOException e) {
                return 0;
            }
        }, worker);
    }

    /** The last {@code max} lines of today's file (newest last), for the "Log" link of the Messages window. */
    public CompletableFuture<String> today(int max) {
        return CompletableFuture.supplyAsync(() -> {
            try {
                Path f = fileOf(LocalDate.now());
                if (!Files.exists(f)) { return ""; }
                List<String> all = Files.readAllLines(f, StandardCharsets.UTF_8);
                return all.stream().skip(Math.max(0, all.size() - Math.max(1, Math.min(max, 5000)))).collect(Collectors.joining("\n"));
            } catch (IOException e) {
                return "";
            }
        }, worker);
    }

    Path fileOf(LocalDate day) { return folder.resolve("activity-" + day + ".log"); }

    /** "2026-12-02 15:20:11 | INPUT | games | text" - kind is one of INPUT / RESULT / ACTION / WARN / ERROR. */
    static String line(Map<String, Object> e) {
        String kind = clean(String.valueOf(e.getOrDefault("type", "ACTION")), 8).toUpperCase();
        if (!List.of("INPUT", "RESULT", "ACTION", "WARN", "ERROR").contains(kind)) { kind = "ACTION"; }
        return LocalDateTime.now().format(STAMP) + " | " + kind + " | " + clean(String.valueOf(e.getOrDefault("source", "page")), 30) + " | " + clean(String.valueOf(e.getOrDefault("text", "")), MAX_TEXT);
    }

    static String clean(String s, int max) {
        String one = s == null ? "" : s.replaceAll("[\\p{Cntrl}&&[^\\t]]+", " ").replace('|', '/').trim();
        return one.length() > max ? one.substring(0, max) + "..." : one;
    }

    @PreDestroy
    void close() { worker.shutdown(); }
}
