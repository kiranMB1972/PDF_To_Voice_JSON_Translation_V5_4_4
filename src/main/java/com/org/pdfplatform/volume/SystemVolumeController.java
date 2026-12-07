package com.org.pdfplatform.volume;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.net.InetAddress;
import java.net.UnknownHostException;
import java.util.Map;
import java.util.concurrent.CompletableFuture;

/**
 * V5.3.1 - NEW endpoint of the system-volume service. Only the PC the application runs on may change its sound level: calls from any other address are
 * refused (a page opened from a Render / network address must never turn a teacher's speakers up). Answers {supported, level 0..100, muted}.
 * POST body: {"level": 0..100} and / or {"muted": true|false}.
 */
@RestController
@RequestMapping("/api/v1/volume")
public class SystemVolumeController {

    private final SystemVolumeService service;

    public SystemVolumeController(SystemVolumeService service) { this.service = service; }

    @GetMapping
    public CompletableFuture<ResponseEntity<Map<String, Object>>> get(HttpServletRequest request) {
        if (!local(request.getRemoteAddr())) { return refused(); }
        return service.read().thenApply(ResponseEntity::ok);
    }

    @PostMapping
    public CompletableFuture<ResponseEntity<Map<String, Object>>> set(@RequestBody Map<String, Object> body, HttpServletRequest request) {
        if (!local(request.getRemoteAddr())) { return refused(); }
        Integer level = body.get("level") instanceof Number n ? n.intValue() : null;
        Boolean muted = body.get("muted") instanceof Boolean b ? b : null;
        return service.apply(level, muted).thenApply(ResponseEntity::ok);
    }

    private static CompletableFuture<ResponseEntity<Map<String, Object>>> refused() {
        return CompletableFuture.completedFuture(ResponseEntity.status(HttpStatus.FORBIDDEN).body(SystemVolumeService.state(false, 0, false, "Only this PC may change its volume")));
    }

    static boolean local(String address) {
        if (address == null) { return false; }
        try { return InetAddress.getByName(address).isLoopbackAddress(); } catch (UnknownHostException e) { return false; }
    }
}
