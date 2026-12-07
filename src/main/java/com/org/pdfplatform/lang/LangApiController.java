package com.org.pdfplatform.lang;

import com.fasterxml.jackson.databind.JsonNode;
import com.org.pdfplatform.jobs.JobRecord;
import com.org.pdfplatform.jobs.JobService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionException;
import java.util.concurrent.Executor;
import java.util.concurrent.Executors;
import java.util.concurrent.Semaphore;

/**
 * Dictionary and picture reading for the page, served by the Language Service microservice behind this application (reached directly or through Kong).
 * Reading ONE page is answered at once; reading many pages is a background job on the job queue (RabbitMQ when it is on) with live progress.
 */
@RestController
@RequestMapping("/api/v1")
public class LangApiController {

    private final LanguageGateway gateway;
    private final PageImages images;
    private final JobService jobs;
    private final Executor pool = Executors.newVirtualThreadPerTaskExecutor();
    private final Semaphore gate = new Semaphore(3, true);

    public LangApiController(LanguageGateway gateway, PageImages images, JobService jobs) {
        this.gateway = gateway;
        this.images = images;
        this.jobs = jobs;
    }

    @GetMapping("/lang/status")
    public ResponseEntity<Map<String, Object>> status() {
        try {
            Map<String, Object> m = new LinkedHashMap<>();
            JsonNode s = gateway.status();
            m.put("available", true);
            m.put("url", gateway.baseUrl());
            m.put("status", s);
            return ResponseEntity.ok(m);
        } catch (LangServiceException e) {
            Map<String, Object> m = new LinkedHashMap<>(gateway.offlineStatus());
            m.put("code", e.getCode());
            m.put("error", e.getMessage());
            m.put("userGuidance", e.getGuidance());
            m.put("guide", LangGuide.of(e.getCode(), e.getMessage(), e.getGuidance()));
            return ResponseEntity.ok(m);
        }
    }

    /** Spell check / proofread passed through to the language service: {lang, text, suggestions} or {lang, text, ai}. */
    @PostMapping("/lang/spell")
    public CompletableFuture<ResponseEntity<Object>> spell(@RequestBody Map<String, Object> body) { return proxy("/spell", body); }

    @PostMapping("/lang/proofread")
    public CompletableFuture<ResponseEntity<Object>> proofread(@RequestBody Map<String, Object> body) { return proxy("/proofread", body); }

    private CompletableFuture<ResponseEntity<Object>> proxy(String path, Map<String, Object> body) {
        return CompletableFuture.supplyAsync(() -> {
            try { return ResponseEntity.<Object>ok(gateway.post(path, body)); }
            catch (LangServiceException e) { return error(e); }
        }, pool);
    }

    /** Reads ONE page of the uploaded PDF by picture (OCR): {page, text, lang, dictionaryHitRate}. page is 1-based. */
    @PostMapping("/ocr/page")
    public CompletableFuture<ResponseEntity<Object>> page(@RequestParam("file") MultipartFile file, @RequestParam("page") int page,
                                                          @RequestParam(value = "lang", defaultValue = "kan+eng") String lang, @RequestParam(value = "dpi", defaultValue = "200") int dpi) throws IOException {
        if (page < 1) return CompletableFuture.completedFuture(error(new LangServiceException("OCR_BAD_PAGE", 400, "The page number must be 1 or more", "Choose a page of the PDF.", null)));
        byte[] pdf = file.getBytes();
        return CompletableFuture.supplyAsync(() -> {
            try {
                gate.acquire();
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                return error(new LangServiceException("LANG_SERVICE_ERROR", 503, "The request was cancelled", "Try again.", e));
            }
            try {
                byte[] png;
                try { png = images.png(pdf, page - 1, dpi); }
                catch (IOException e) { return error(new LangServiceException("OCR_BAD_PAGE", 400, e.getMessage(), "Check that the page exists in the PDF.", e)); }
                JsonNode r = gateway.ocr(png, lang, 3);
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("page", page);
                m.put("text", r.path("text").asText(""));
                m.put("lang", r.path("lang").asText(lang));
                if (r.has("dictionaryHitRate")) m.put("dictionaryHitRate", r.get("dictionaryHitRate").asDouble());
                m.put("millis", r.path("millis").asLong());
                return ResponseEntity.<Object>ok(m);
            } catch (LangServiceException e) {
                return error(e);
            } finally {
                gate.release();
            }
        }, pool);
    }

    /** Reads a PICTURE (PNG / JPEG) that was uploaded directly - used by the Language Workbench. */
    @PostMapping("/ocr/image")
    public CompletableFuture<ResponseEntity<Object>> image(@RequestParam("file") MultipartFile file, @RequestParam(value = "lang", defaultValue = "kan+eng") String lang) throws IOException {
        byte[] bytes = file.getBytes();
        return CompletableFuture.supplyAsync(() -> {
            try {
                gate.acquire();
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                return error(new LangServiceException("LANG_SERVICE_ERROR", 503, "The request was cancelled", "Try again.", e));
            }
            try {
                JsonNode r = gateway.ocr(bytes, lang, 3);
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("text", r.path("text").asText(""));
                m.put("lang", r.path("lang").asText(lang));
                m.put("characters", r.path("characters").asInt());
                if (r.has("dictionaryHitRate")) m.put("dictionaryHitRate", r.get("dictionaryHitRate").asDouble());
                return ResponseEntity.<Object>ok(m);
            } catch (LangServiceException e) {
                return error(e);
            } finally {
                gate.release();
            }
        }, pool);
    }

    /** Reads SEVERAL pages in the background: answers at once with a job id; poll GET /api/v1/jobs/{id}?since=N. pages = "3,5,9". */
    @PostMapping("/ocr/job")
    public ResponseEntity<Object> job(@RequestParam("file") MultipartFile file, @RequestParam("pages") String pages,
                                      @RequestParam(value = "lang", defaultValue = "kan+eng") String lang, @RequestParam(value = "dpi", defaultValue = "200") int dpi) throws IOException {
        List<Integer> list = new ArrayList<>();
        try {
            for (String p : pages.split(",")) if (!p.isBlank()) list.add(Integer.parseInt(p.strip()));
        } catch (NumberFormatException e) {
            return error(new LangServiceException("OCR_BAD_PAGE", 400, "The page list must be numbers like 3,5,9", "Choose the pages again.", e));
        }
        if (list.isEmpty() || list.size() > 2000 || list.stream().anyMatch(p -> p < 1)) {
            return error(new LangServiceException("OCR_BAD_PAGE", 400, "Send 1 to 2000 page numbers (each 1 or more)", "Choose the pages again.", null));
        }
        if (!lang.matches("[a-z_]{2,8}(\\+[a-z_]{2,8}){0,3}")) return error(new LangServiceException("OCR_BAD_LANGUAGE", 400, "Unknown OCR language", "Use for example kan, tam or kan+eng.", null));
        String header = "{\"lang\":\"" + lang + "\",\"dpi\":" + Math.max(72, Math.min(400, dpi)) + ",\"pages\":" + list + "}";
        JobRecord r = jobs.submit(JobService.TYPE_OCR_DOC, "ocr-" + (file.getOriginalFilename() == null ? "document" : file.getOriginalFilename()), OcrDocJobWorker.pack(header, file.getBytes()));
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("jobId", r.getId());
        m.put("status", r.getStatus().name());
        m.put("queue", r.getQueue());
        m.put("pages", list.size());
        return ResponseEntity.accepted().body(m);
    }

    private static ResponseEntity<Object> error(LangServiceException e) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("code", e.getCode());
        m.put("error", e.getMessage());
        m.put("userGuidance", e.getGuidance());
        m.put("guide", LangGuide.of(e.getCode(), e.getMessage(), e.getGuidance()));
        return ResponseEntity.status(e.getStatus()).body(m);
    }
}
