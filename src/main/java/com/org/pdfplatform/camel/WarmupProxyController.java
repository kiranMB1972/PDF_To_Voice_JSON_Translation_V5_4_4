/* V5.0.2 - NEW (package camel): the page's door to the Camel model warm-up scheduler microservice (camel-json-services/camel-json-warmup, port 8104). */
package com.org.pdfplatform.camel;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.concurrent.CompletableFuture;

/** Used ONLY by js/camel-warmup.js. When the service is off the answer is 503 and the page simply does no extra warm-up (the reader's own warm-up is untouched). */
@RestController
@RequestMapping("/api/v1/warmup")
public class WarmupProxyController {
    private final CamelForward fwd;

    public WarmupProxyController(@Value("${camel-warmup.url:http://localhost:8104/api/v1/warmup}") String base, @Value("${camel-warmup.timeout-ms:3000}") long timeoutMs) {
        this.fwd = new CamelForward(base, "CAMEL_WARMUP_OFFLINE", timeoutMs);
    }

    @PostMapping("/next")
    public CompletableFuture<ResponseEntity<String>> next(@RequestBody String body) { return fwd.post("/next", body); }

    @PostMapping("/report")
    public CompletableFuture<ResponseEntity<String>> report(@RequestBody String body) { return fwd.post("/report", body); }

    @GetMapping("/status")
    public CompletableFuture<ResponseEntity<String>> status() { return fwd.get("/status"); }
}
