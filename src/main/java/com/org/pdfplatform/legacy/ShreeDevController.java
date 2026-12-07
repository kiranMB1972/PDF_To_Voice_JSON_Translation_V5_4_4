package com.org.pdfplatform.legacy;

import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;

/**
 * V5.3.1 - NEW endpoint of the Shree-Dev converter service.
 * POST /api/v1/legacy/shreedev        {"text":"..."}            -> {"text":"<Unicode Devanagari>"}
 * POST /api/v1/legacy/shreedev/pages  {"pages":["...","..."]}   -> {"pages":[...]}   (same order; a page that is not old-font text comes back unchanged)
 * POST /api/v1/legacy/shreedev/check  {"text":"..."}            -> {"shreeDev":true|false,"converted":"..."}
 */
@RestController
@RequestMapping("/api/v1/legacy/shreedev")
public class ShreeDevController {

    private final ShreeDevService service;

    public ShreeDevController(ShreeDevService service) { this.service = service; }

    @PostMapping
    public CompletableFuture<Map<String, String>> convert(@RequestBody Map<String, String> body) {
        return service.convert(body.get("text")).thenApply(t -> Map.of("text", t));
    }

    @PostMapping("/pages")
    public CompletableFuture<Map<String, List<String>>> pages(@RequestBody Map<String, List<String>> body) {
        return service.convertPages(body.getOrDefault("pages", List.of())).thenApply(p -> Map.of("pages", p));
    }

    @PostMapping("/check")
    public CompletableFuture<Map<String, Object>> check(@RequestBody Map<String, String> body) {
        return service.check(body.get("text"));
    }
}
