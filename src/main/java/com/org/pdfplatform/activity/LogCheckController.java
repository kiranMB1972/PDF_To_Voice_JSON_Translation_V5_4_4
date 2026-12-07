package com.org.pdfplatform.activity;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;

/**
 * V5.4 - NEW endpoint of the Log check service ({@link LogCheckService}) - the "Log check" link at the top of the 8089 page (Admin / developer).
 * <pre>
 *   GET /api/v1/logcheck/sources?day=YYYY-MM-DD           every microservice / source: state (running / stopped / not started), counts, log file
 *   GET /api/v1/logcheck/view?day=&source=all|NAME&failures=true|false&lines=N    the lines (newest last)
 *   GET /api/v1/logcheck/days                              the days that have logs (newest first)
 *   GET /api/v1/logcheck/report?day=                       one .txt report to save and attach to an e-mail (offline)
 * </pre>
 * Like the activity log: answers only on this PC (loopback) - a log may name files and users, it is never served to the network.
 */
@RestController
@RequestMapping("/api/v1/logcheck")
public class LogCheckController {

    private final LogCheckService service;

    public LogCheckController(LogCheckService service) { this.service = service; }

    @GetMapping("/sources")
    public CompletableFuture<ResponseEntity<List<Map<String, Object>>>> sources(@RequestParam(required = false) String day, HttpServletRequest request) {
        if (!ActivityLogController.local(request.getRemoteAddr())) return CompletableFuture.completedFuture(ResponseEntity.status(HttpStatus.FORBIDDEN).body(List.of()));
        return service.sources(day(day)).thenApply(ResponseEntity::ok);
    }

    @GetMapping(value = "/view", produces = MediaType.TEXT_PLAIN_VALUE + ";charset=UTF-8")
    public CompletableFuture<ResponseEntity<String>> view(@RequestParam(required = false) String day, @RequestParam(defaultValue = "all") String source,
                                                          @RequestParam(defaultValue = "true") boolean failures, @RequestParam(defaultValue = "3000") int lines,
                                                          HttpServletRequest request) {
        if (!ActivityLogController.local(request.getRemoteAddr())) return CompletableFuture.completedFuture(ResponseEntity.status(HttpStatus.FORBIDDEN).body(""));
        return service.view(day(day), source, failures, lines).thenApply(ResponseEntity::ok);
    }

    @GetMapping("/days")
    public CompletableFuture<ResponseEntity<List<String>>> days(HttpServletRequest request) {
        if (!ActivityLogController.local(request.getRemoteAddr())) return CompletableFuture.completedFuture(ResponseEntity.status(HttpStatus.FORBIDDEN).body(List.of()));
        return service.days().thenApply(ResponseEntity::ok);
    }

    @GetMapping("/report")
    public CompletableFuture<ResponseEntity<byte[]>> report(@RequestParam(required = false) String day, HttpServletRequest request) {
        if (!ActivityLogController.local(request.getRemoteAddr())) return CompletableFuture.completedFuture(ResponseEntity.status(HttpStatus.FORBIDDEN).body(new byte[0]));
        LocalDate d = day(day);
        return service.report(d).thenApply(t -> ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + service.fileName(d) + "\"")
                .contentType(new MediaType("text", "plain", StandardCharsets.UTF_8))
                .body(t.getBytes(StandardCharsets.UTF_8)));
    }

    static LocalDate day(String d) {
        if (d == null || d.isBlank()) return LocalDate.now();
        try { return LocalDate.parse(d.trim()); } catch (DateTimeParseException e) { return LocalDate.now(); }
    }
}
