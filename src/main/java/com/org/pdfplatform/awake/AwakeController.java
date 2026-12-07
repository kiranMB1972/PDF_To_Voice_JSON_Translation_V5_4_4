package com.org.pdfplatform.awake;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;
import java.util.concurrent.CompletableFuture;

/**
 * V5.4.4 - NEW. The page's door to the AWAKE GUARD ({@link AwakeService}); used only by js/v544-awake.js.
 *   GET  /api/v1/awake/ping                 tiny heartbeat (keeps the connection and the JVM warm; does not end a rest)
 *   POST /api/v1/awake/rest?reason=         the page is hidden / unused - rest (low priority, memory handed back)
 *   POST /api/v1/awake/wake?reason=&waited= mouse / key / tab back - wake at once, Camel services poked in parallel
 *   GET  /api/v1/awake/status               the guard's state (Log check, developer)
 * Every answer is "no-store" so a sleeping Edge can never show an old one.
 */
@RestController
@RequestMapping("/api/v1/awake")
public class AwakeController {
    private final AwakeService awake;

    public AwakeController(AwakeService awake) { this.awake = awake; }

    @GetMapping("/ping")
    public ResponseEntity<Map<String, Object>> ping() { return fresh(awake.ping()); }

    @PostMapping("/rest")
    public ResponseEntity<Map<String, Object>> rest(@RequestParam(value = "reason", required = false) String reason) { return fresh(awake.rest(reason)); }

    @PostMapping("/wake")
    public CompletableFuture<ResponseEntity<Map<String, Object>>> wake(@RequestParam(value = "reason", required = false) String reason,
                                                                       @RequestParam(value = "waited", required = false, defaultValue = "0") long waited) {
        return awake.wake(reason, waited).thenApply(AwakeController::fresh);
    }

    @GetMapping("/status")
    public ResponseEntity<Map<String, Object>> status() { return fresh(awake.state()); }

    private static ResponseEntity<Map<String, Object>> fresh(Map<String, Object> body) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body);
    }
}
