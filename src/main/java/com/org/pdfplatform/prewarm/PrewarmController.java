package com.org.pdfplatform.prewarm;

import com.org.pdfplatform.pageimage.PageImageController;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

/**
 * V5.2.2 - NEW. The start-up pre-translation (see {@link PrewarmService}).
 * <pre>
 * POST /api/v1/prewarm/run?wait=90       start it (or join the run already going); wait up to N seconds for the report - used by the batch / shell files
 * GET  /api/v1/prewarm/status            the last report
 * GET  /api/v1/prewarm/pages?fp=&amp;lang=   the pre-translated pages of one file + language (js/v53-prewarm.js)
 * POST /api/v1/prewarm/language          {lang}                          the language just chosen (newest first)
 * POST /api/v1/prewarm/remember          {documentId, fp, fileName}      the file just analysed -> {needFile:true} when the server has no copy of it
 * POST /api/v1/prewarm/remember-file     multipart file (+ fp)           the browser hands the file over once (this PC to this PC)
 * </pre>
 */
@RestController
@RequestMapping("/api/v1/prewarm")
public class PrewarmController {

    private final PrewarmService service;
    private final ObjectProvider<PageImageController> pictures;

    public PrewarmController(PrewarmService service, ObjectProvider<PageImageController> pictures) {
        this.service = service;
        this.pictures = pictures;
    }

    @PostMapping("/run")
    public Map<String, Object> run(@RequestParam(name = "wait", defaultValue = "0") int waitSeconds,
                                   @RequestParam(name = "trigger", defaultValue = "batch") String trigger) {
        CompletableFuture<PrewarmService.Report> f = service.run(trigger.replaceAll("[^A-Za-z0-9_-]", "").isEmpty() ? "batch" : trigger.replaceAll("[^A-Za-z0-9_-]", ""));
        PrewarmService.Report r = service.last();
        if (waitSeconds > 0) {
            try {
                r = f.get(Math.min(300, waitSeconds), TimeUnit.SECONDS);
            } catch (TimeoutException e) {
                r = service.last();                     // still running: the report says RUNNING
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            } catch (java.util.concurrent.ExecutionException e) {
                r = service.last();
            }
        }
        return out(r);
    }

    @GetMapping("/status")
    public Map<String, Object> status() {
        return out(service.last());
    }

    @GetMapping("/pages")
    public Map<String, Object> pages(@RequestParam("fp") String fp, @RequestParam("lang") String lang) {
        Map<String, Object> pages = new LinkedHashMap<>();
        service.store().pages(fp, lang).forEach((no, p) -> pages.put(String.valueOf(no), Map.of("text", p.text(), "engine", p.engine())));
        return Map.of("pages", pages);
    }

    @PostMapping("/language")
    public Map<String, Object> language(@RequestBody Map<String, Object> body) {
        service.store().rememberLanguage(String.valueOf(body.get("lang")));
        return Map.of("languages", service.store().languages());
    }

    @PostMapping("/remember")
    public Map<String, Object> remember(@RequestBody Map<String, Object> body) {
        String id = String.valueOf(body.get("documentId")), fp = String.valueOf(body.get("fp")), name = String.valueOf(body.get("fileName"));
        Object lang = body.get("lang");
        if (lang != null) {
            service.store().rememberLanguage(String.valueOf(lang));
        }
        if (!PrewarmStore.validFp(fp)) {
            return Map.of("ok", false);
        }
        if (service.store().lastDocument().map(d -> d.fp().equals(fp)).orElse(false)) {
            service.store().touch(fp);
            return Map.of("ok", true, "needFile", false);
        }
        PageImageController pc = pictures.getIfAvailable();
        byte[] pdf = pc == null ? null : pc.store().get(id);
        if (pdf != null && PrewarmStore.fingerprint(pdf).equals(fp)) {
            try {
                service.store().rememberDocument(pdf, name);
                service.store().touch(fp);
                return Map.of("ok", true, "needFile", false);
            } catch (IOException e) {
                return Map.of("ok", false, "needFile", false);
            }
        }
        return Map.of("ok", true, "needFile", true);
    }

    @PostMapping("/remember-file")
    public ResponseEntity<Map<String, Object>> rememberFile(@RequestParam("file") MultipartFile file) throws IOException {
        byte[] bytes = file.getBytes();
        if (bytes.length < 5) {
            return ResponseEntity.badRequest().body(Map.of("ok", false));
        }
        service.store().rememberDocument(bytes, file.getOriginalFilename());
        String fp = PrewarmStore.fingerprint(bytes);
        service.store().touch(fp);
        return ResponseEntity.ok(Map.of("ok", true, "fp", fp));
    }

    private static Map<String, Object> out(PrewarmService.Report r) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("state", r.state());
        m.put("message", r.message());
        m.put("trigger", r.trigger());
        m.put("source", r.source());
        m.put("fileName", r.fileName());
        m.put("engine", r.engine());
        m.put("languages", r.languages());
        m.put("pagesReady", r.pagesReady());
        m.put("pagesNew", r.pagesNew());
        m.put("pagesFailed", r.pagesFailed());
        m.put("millis", r.millis());
        return m;
    }
}
