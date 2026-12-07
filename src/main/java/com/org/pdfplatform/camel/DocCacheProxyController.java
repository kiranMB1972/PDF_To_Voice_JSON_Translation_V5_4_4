/* V5.0.2 - NEW (package camel): the page's door to the Camel document page cache microservice (camel-json-services/camel-json-doccache, port 8103). */
package com.org.pdfplatform.camel;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.CompletableFuture;

/** Used ONLY by js/camel-doccache.js. Nothing in Analyze, Play or the language lists calls it; when the service is off the answer is 503 and the page carries on. */
@RestController
@RequestMapping("/api/v1/doccache")
public class DocCacheProxyController {
    private final CamelForward fwd;

    public DocCacheProxyController(@Value("${camel-doccache.url:http://localhost:8103/api/v1/doc}") String base, @Value("${camel-doccache.timeout-ms:5000}") long timeoutMs) {
        this.fwd = new CamelForward(base, "CAMEL_DOCCACHE_OFFLINE", timeoutMs);
    }

    @PostMapping("/pages")
    public CompletableFuture<ResponseEntity<String>> put(@RequestBody String body) { return fwd.post("/pages", body); }

    @GetMapping("/pages")
    public CompletableFuture<ResponseEntity<String>> get(@RequestParam("key") String key, @RequestParam(name = "from", defaultValue = "1") int from, @RequestParam(name = "count", defaultValue = "3") int count) {
        return fwd.get("/pages?key=" + enc(key) + "&from=" + Math.max(1, from) + "&count=" + Math.max(1, Math.min(50, count)));
    }

    @GetMapping("/info")
    public CompletableFuture<ResponseEntity<String>> info(@RequestParam("key") String key) { return fwd.get("/info?key=" + enc(key)); }

    @DeleteMapping("/{key}")
    public CompletableFuture<ResponseEntity<String>> forget(@PathVariable("key") String key) { return fwd.delete("/" + enc(key)); }

    @GetMapping("/status")
    public CompletableFuture<ResponseEntity<String>> status() { return fwd.get("/status"); }

    private static String enc(String s) { return URLEncoder.encode(s == null ? "" : s, StandardCharsets.UTF_8); }
}
