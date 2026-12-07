package com.org.pdfplatform.activity;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.net.InetAddress;
import java.net.UnknownHostException;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;

/**
 * V5.3.1 - NEW endpoint of the activity-log service. POST {"entries":[{"type","source","text"}]} appends to today's log; GET returns today's last lines as plain text.
 * Only the PC the application runs on may use it (a log must never be read or filled from another address).
 */
@RestController
@RequestMapping("/api/v1/activity")
public class ActivityLogController {

    private final ActivityLogService service;

    public ActivityLogController(ActivityLogService service) { this.service = service; }

    @PostMapping
    @SuppressWarnings("unchecked")
    public CompletableFuture<ResponseEntity<Map<String, Object>>> add(@RequestBody Map<String, Object> body, HttpServletRequest request) {
        if (!local(request.getRemoteAddr())) { return CompletableFuture.completedFuture(ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("written", 0))); }
        Object raw = body.get("entries");
        List<Map<String, Object>> entries = raw instanceof List<?> l ? (List<Map<String, Object>>) l : List.of();
        return service.write(entries).thenApply(n -> ResponseEntity.ok(Map.<String, Object>of("written", n)));
    }

    @GetMapping(produces = MediaType.TEXT_PLAIN_VALUE + ";charset=UTF-8")
    public CompletableFuture<ResponseEntity<String>> today(@RequestParam(defaultValue = "300") int lines, HttpServletRequest request) {
        if (!local(request.getRemoteAddr())) { return CompletableFuture.completedFuture(ResponseEntity.status(HttpStatus.FORBIDDEN).body("")); }
        return service.today(lines).thenApply(ResponseEntity::ok);
    }

    static boolean local(String address) {
        if (address == null) { return false; }
        try { return InetAddress.getByName(address).isLoopbackAddress(); } catch (UnknownHostException e) { return false; }
    }
}
