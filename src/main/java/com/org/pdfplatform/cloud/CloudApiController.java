package com.org.pdfplatform.cloud;

import com.org.pdfplatform.jobs.JobRecord;
import com.org.pdfplatform.jobs.JobService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

/**
 * Cloud translation + speech for the page: Azure Translator, Sarvam Translate, Sarvam Bulbul v3.
 * Keys stay on the server; nothing here is used unless a key is set (the free Edge translator and Edge voices stay the default).
 */
@RestController
@RequestMapping("/api/v1/cloud")
public class CloudApiController {

    public record TranslateRequest(String engine, String text, String target, String source) { }

    public record PageRequest(int page, String text) { }

    public record BatchRequest(String engine, String target, String source, List<PageRequest> pages) { }

    public record TtsRequest(String text, String lang, String speaker, Double pace) { }

    private static final int MAX_PAGES_PER_BATCH = 20;

    public record JobRequest(String engine, String target, String source, String fileName, List<PageRequest> pages) { }

    private static final int MAX_PAGES_PER_JOB = 3000;

    private final CloudPipeline pipeline;
    private final JobService jobs;
    private final VoiceCircuitBreaker voiceBreaker;
    private final long ttsTimeoutMs;

    public CloudApiController(CloudPipeline pipeline, JobService jobs, VoiceCircuitBreaker voiceBreaker,
                              @Value("${cloud.voice.timeout-ms:10000}") long ttsTimeoutMs) {
        this.pipeline = pipeline;
        this.jobs = jobs;
        this.voiceBreaker = voiceBreaker;
        this.ttsTimeoutMs = ttsTimeoutMs;
    }

    @GetMapping("/status")
    public Map<String, Object> status() {
        SarvamClient sv = pipeline.sarvam();
        Map<String, Object> m = new LinkedHashMap<>();
        List<Map<String, Object>> engines = new ArrayList<>();
        engines.add(engine("azure", "Azure Translator", pipeline.enabled("azure"), true, false,
                "Fastest: many pages per request. All ten languages.", "Set AZURE_TRANSLATOR_KEY (+ AZURE_TRANSLATOR_REGION)."));
        engines.add(engine("sarvam", "Sarvam (Translate + Bulbul v3 voice)", pipeline.enabled("sarvam"), true, true,
                "Best for Indian languages; Bulbul v3 voices for Kannada, Tamil, Telugu, Malayalam, Hindi, Marathi, English.", "Set SARVAM_API_KEY."));
        m.put("engines", engines);
        m.put("maxParallel", pipeline.maxParallel());
        m.put("sarvamSpeakers", sv.speakers());
        m.put("voiceBreaker", voiceBreaker.snapshot().toMap());
        m.put("sarvamDefaultSpeaker", sv.defaultSpeaker());
        m.put("sarvamVoiceLanguages", List.of("kn", "ta", "te", "ml", "hi", "mr", "en"));
        return m;
    }

    private static Map<String, Object> engine(String id, String label, boolean enabled, boolean translate, boolean tts, String note, String how) {
        Map<String, Object> e = new LinkedHashMap<>();
        e.put("id", id);
        e.put("label", label);
        e.put("enabled", enabled);
        e.put("translate", translate);
        e.put("tts", tts);
        e.put("note", note);
        e.put("howToEnable", enabled ? "" : how);
        return e;
    }

    @PostMapping("/translate")
    public CompletableFuture<ResponseEntity<Map<String, Object>>> translate(@RequestBody TranslateRequest req) {
        return pipeline.translateAsync(req.engine(), req.text(), req.target(), req.source()).handle((t, ex) -> {
            if (ex != null) {
                return error(ex);
            }
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("translation", t.text());
            m.put("engine", t.engine());
            m.put("pieces", t.pieces());
            m.put("sameLanguage", t.sameLanguage());
            m.put("sourceLanguage", t.source());
            m.put("target", t.target());
            return ResponseEntity.ok(m);
        });
    }

    /** Several pages in one request, translated in parallel; a failing page does not spoil the others. */
    @PostMapping("/translate-batch")
    public CompletableFuture<ResponseEntity<Map<String, Object>>> translateBatch(@RequestBody BatchRequest req) {
        if (req.pages() == null || req.pages().isEmpty() || req.pages().size() > MAX_PAGES_PER_BATCH) {
            return CompletableFuture.completedFuture(error(new CloudException(CloudException.BAD_REQUEST, 400,
                    "Send 1 to " + MAX_PAGES_PER_BATCH + " pages per request", "Split the pages into smaller groups.")));
        }
        long started = System.nanoTime();
        List<CloudPipeline.PageIn> pages = new ArrayList<>();
        for (PageRequest p : req.pages()) {
            pages.add(new CloudPipeline.PageIn(p.page(), p.text()));
        }
        return pipeline.translatePagesAsync(req.engine(), req.target(), req.source(), pages).handle((list, ex) -> {
            if (ex != null) {
                return error(ex);
            }
            List<Map<String, Object>> results = new ArrayList<>();
            for (CloudPipeline.PageOut o : list) {
                Map<String, Object> r = new LinkedHashMap<>();
                r.put("page", o.page());
                r.put("ok", o.ok());
                if (o.ok()) {
                    r.put("translation", o.translation());
                } else {
                    r.put("code", o.code());
                    r.put("error", o.message());
                    r.put("userGuidance", o.guidance());
                    r.put("guide", guide(o.code(), o.message(), o.guidance()));
                }
                results.add(r);
            }
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("results", results);
            m.put("elapsedMs", (System.nanoTime() - started) / 1_000_000);
            m.put("engine", req.engine());
            m.put("target", req.target());
            return ResponseEntity.ok(m);
        });
    }

    /**
     * Translate the whole document in the background: the pages go to the job queue (RabbitMQ when it is on, otherwise the in-process queue) and
     * the page polls GET /api/v1/jobs/{id}?since=N for the finished pages while it keeps reading.
     */
    @PostMapping("/jobs")
    public ResponseEntity<Map<String, Object>> startJob(@RequestBody JobRequest req) {
        try {
            if (req.pages() == null || req.pages().isEmpty() || req.pages().size() > MAX_PAGES_PER_JOB) {
                throw new CloudException(CloudException.BAD_REQUEST, 400, "Send 1 to " + MAX_PAGES_PER_JOB + " pages", "Choose a smaller document or split it.");
            }
            pipeline.preflight(req.engine(), req.target());
            List<CloudDocJobWorker.Page> pages = new ArrayList<>();
            for (PageRequest p : req.pages()) {
                if (p.text() != null && !p.text().isBlank()) {
                    pages.add(new CloudDocJobWorker.Page(p.page(), p.text()));
                }
            }
            byte[] data = new com.fasterxml.jackson.databind.ObjectMapper()
                    .writeValueAsBytes(new CloudDocJobWorker.Payload(req.engine(), req.target(), req.source(), pages));
            JobRecord r = jobs.submit(JobService.TYPE_TRANSLATE_DOC, req.fileName() == null ? "document.pdf" : req.fileName(), data);
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("jobId", r.getId());
            m.put("status", r.getStatus().name());
            m.put("queue", r.getQueue());
            m.put("total", pages.size());
            return ResponseEntity.accepted().body(m);
        } catch (CloudException e) {
            return error(e);
        } catch (java.io.IOException e) {
            return error(new CloudException(CloudException.ENGINE_ERROR, 500, "The background job could not be queued: " + e.getMessage(), "Try again.", e));
        }
    }

    /**
     * V4.4: guarded by the voice circuit breaker. While it is open the answer is CLOUD_VOICE_PAUSED at once (no call to the cloud),
     * so every page switches to the Edge voice instantly; every real call has a time limit (cloud.voice.timeout-ms) and its result
     * feeds the breaker.
     */
    @PostMapping("/tts")
    public CompletableFuture<ResponseEntity<Map<String, Object>>> tts(@RequestBody TtsRequest req) {
        if (!voiceBreaker.tryAcquire()) {
            return CompletableFuture.completedFuture(paused());
        }
        double pace = req.pace() == null ? 1.0 : req.pace();
        CompletableFuture<SarvamClient.Audio> call;
        try {
            call = pipeline.ttsAsync(req.text(), req.lang(), req.speaker(), pace);
        } catch (RuntimeException e) {
            call = CompletableFuture.failedFuture(e);
        }
        return call.orTimeout(ttsTimeoutMs, TimeUnit.MILLISECONDS).handle((a, ex) -> {
            if (ex != null) {
                voiceBreaker.onFailure(codeOf(ex));
                return error(ex);
            }
            voiceBreaker.onSuccess();
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("audio", a.base64());
            m.put("mime", a.mime());
            m.put("engine", "sarvam-bulbul-v3");
            m.put("speaker", a.speaker());
            m.put("language", a.language());
            return ResponseEntity.ok(m);
        });
    }

    private ResponseEntity<Map<String, Object>> paused() {
        VoiceCircuitBreaker.Snapshot s = voiceBreaker.snapshot();
        Map<String, Object> m = new LinkedHashMap<>();
        String guidance = "The free Microsoft Edge voice reads instead. The cloud voice is tried again in about " + Math.max(1, (s.retryInSeconds() + 59) / 60) + " min.";
        m.put("code", CloudException.VOICE_PAUSED);
        m.put("error", "The cloud voice is paused after: " + s.reason());
        m.put("userGuidance", guidance);
        m.put("retryInSeconds", s.retryInSeconds());
        m.put("voiceBreaker", s.toMap());
        m.put("guide", guide(CloudException.VOICE_PAUSED, "The cloud voice is paused", guidance));
        return ResponseEntity.status(503).body(m);
    }

    /** The breaker's view of a failure: the CloudException code, CLOUD_TIMEOUT for a time-out, otherwise CLOUD_ENGINE_ERROR. */
    static String codeOf(Throwable ex) {
        Throwable t = ex;
        while (t instanceof CompletionException && t.getCause() != null) {
            t = t.getCause();
        }
        if (t instanceof CloudException ce) {
            return ce.getCode();
        }
        if (t instanceof TimeoutException) {
            return CloudException.TIMEOUT;
        }
        return CloudException.ENGINE_ERROR;
    }

    private static ResponseEntity<Map<String, Object>> error(Throwable ex) {
        Throwable t = ex;
        while (t instanceof CompletionException && t.getCause() != null) {
            t = t.getCause();
        }
        int status = 502;
        String code = CloudException.ENGINE_ERROR, message = String.valueOf(t.getMessage()), guidance = "Try again.";
        if (t instanceof TimeoutException) {
            status = 504;
            code = CloudException.TIMEOUT;
            message = "The cloud voice did not answer in time";
            guidance = "The free Microsoft Edge voice takes over; the cloud voice is tried again later.";
        }
        if (t instanceof CloudException ce) {
            status = ce.getHttpStatus();
            code = ce.getCode();
            message = ce.getMessage();
            guidance = ce.getGuidance();
        }
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("code", code);
        m.put("error", message);
        m.put("userGuidance", guidance);
        m.put("guide", guide(code, message, guidance));
        return ResponseEntity.status(status).body(m);
    }

    /** The same shape as ErrorGuide.Guide, so the page shows the usual coloured how-to-fix card. */
    public static Map<String, Object> guide(String code, String message, String guidance) {
        Map<String, Object> g = new LinkedHashMap<>();
        g.put("code", code);
        g.put("category", "TRANSLATION");
        String headline;
        String emoji;
        List<String> steps;
        switch (code == null ? "" : code) {
            case CloudException.KEY_MISSING -> {
                headline = "This cloud engine has no key yet";
                emoji = "\uD83D\uDD11";
                steps = List.of("Get a key: Azure portal (Translator, free tier) or dashboard.sarvam.ai.", "Set it as an environment variable (AZURE_TRANSLATOR_KEY / SARVAM_API_KEY) or in application.yml.", "Restart the app and click the engine chip.");
            }
            case CloudException.KEY_INVALID -> {
                headline = "The cloud engine refused the key";
                emoji = "\uD83D\uDEAB";
                steps = List.of("Copy the key again from the provider's page - no spaces.", "Azure also needs the REGION of the resource (AZURE_TRANSLATOR_REGION).", "Restart the app.");
            }
            case CloudException.RATE_LIMIT -> {
                headline = "The cloud engine is busy";
                emoji = "\u23F3";
                steps = List.of("Wait a minute, then press Play again.", "Lower cloud.max-parallel in application.yml if it repeats.", "Check the plan's monthly quota.");
            }
            case CloudException.UNSUPPORTED -> {
                headline = "This engine does not do that language";
                emoji = "\uD83C\uDF0D";
                steps = List.of("Azure Translator handles all ten languages.", "Sarvam handles the Indian languages (and Bulbul voices for kn, ta, te, ml, hi, mr, en).", "Switch the Mode / Voice engine.");
            }
            case CloudException.VOICE_PAUSED -> {
                headline = "The cloud voice is resting - the Edge voice reads";
                emoji = "\uD83D\uDD04";
                steps = List.of("Nothing to do: reading continues with the free Microsoft Edge Natural voice.", "The cloud voice is tried again automatically after a few minutes.", "To check now: open /api/v1/cloud/status (voiceBreaker).");
            }
            case CloudException.TIMEOUT -> {
                headline = "The cloud voice was too slow";
                emoji = "\u23F1\uFE0F";
                steps = List.of("The free Microsoft Edge voice takes over at once.", "Check the internet connection.", "Raise cloud.voice.timeout-ms in application.yml if the network is always slow.");
            }
            case CloudException.UNREACHABLE -> {
                headline = "The cloud engine cannot be reached";
                emoji = "\uD83D\uDCE1";
                steps = List.of("Check the internet connection.", "Check any firewall or proxy.", "Press Play again.");
            }
            default -> {
                headline = "The cloud engine had a problem";
                emoji = "\u2601\uFE0F";
                steps = List.of("Press Play again.", "If it repeats, switch Mode to Translate - Microsoft Edge (free).");
            }
        }
        g.put("emoji", emoji);
        g.put("headline", headline);
        g.put("reason", guidance == null ? message : guidance);
        g.put("steps", steps);
        g.put("tip", "The free Microsoft Edge translator and Edge Natural voices always stay available as the fallback.");
        return g;
    }
}
