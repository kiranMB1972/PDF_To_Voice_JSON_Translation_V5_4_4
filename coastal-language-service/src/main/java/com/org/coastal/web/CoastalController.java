package com.org.coastal.web;

import com.org.coastal.core.ArabicScriptDetector;
import com.org.coastal.core.CoastalCatalog;
import com.org.coastal.core.CoastalException;
import com.org.coastal.core.CoastalLanguage;
import com.org.coastal.core.IndicScript;
import com.org.coastal.engine.BatchTranslator;
import com.org.coastal.engine.LlmPort;
import com.org.coastal.engine.TranslateEngine;
import com.org.coastal.engine.TranslationChain;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

/**
 * /api/v1/coastal/*  (reached by the browser through the main application, or through Kong at /coastal/*).
 *   GET  languages    the five languages with scripts, Indian-accent voices and which engines serve each
 *   GET  status       every engine: configured or not, and what to set
 *   POST translate    {text, source, target, engine?}  -> {translation, engine, experimental, fallbackLanguage, warnings, attempts}
 *   POST script       {text, from, to, digits?, dropVedic?}   Devanagari <-> Kannada letter for letter
 *   POST detect       {text}  Arabic / Persian / Urdu from the letters, and the script
 */
@RestController
@RequestMapping("/api/v1/coastal")
public class CoastalController {

    private final TranslationChain chain;
    private final BatchTranslator batch;
    private final LlmPort llm;
    private final int maxChars;
    private final int maxBatchPages;
    private final long batchTimeoutMs;
    private final String springAiVersion;

    public CoastalController(TranslationChain chain, BatchTranslator batch, LlmPort llm,
                             @Value("${coastal.max-text-chars:60000}") int maxChars,
                             @Value("${coastal.batch.max-pages:500}") int maxBatchPages,
                             @Value("${coastal.batch.timeout-ms:900000}") long batchTimeoutMs,
                             @Value("${coastal.spring-ai.version:unknown}") String springAiVersion) {
        this.chain = chain;
        this.batch = batch;
        this.llm = llm;
        this.maxChars = maxChars;
        this.maxBatchPages = maxBatchPages;
        this.batchTimeoutMs = batchTimeoutMs;
        this.springAiVersion = springAiVersion;
    }

    @GetMapping("/languages")
    public List<Map<String, Object>> languages() {
        List<Map<String, Object>> out = new ArrayList<>();
        for (CoastalLanguage l : CoastalCatalog.ALL) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("code", l.code());
            m.put("englishName", l.englishName());
            m.put("nativeName", l.nativeName());
            m.put("rtl", l.rtl());
            m.put("defaultScript", l.defaultScript());
            m.put("scripts", l.scripts());
            m.put("voices", l.voices());
            m.put("note", l.note());
            List<Map<String, Object>> engines = new ArrayList<>();
            for (String id : l.engineOrder()) {
                for (TranslateEngine e : chain.engines()) {
                    if (e.id().equals(id)) {
                        engines.add(engineInfo(e, l.code()));
                    }
                }
            }
            m.put("engines", engines);
            m.put("translationReady", engines.stream().anyMatch(x -> Boolean.TRUE.equals(x.get("configured"))));
            out.add(m);
        }
        return out;
    }

    private static Map<String, Object> engineInfo(TranslateEngine e, String lang) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", e.id());
        m.put("label", e.label());
        m.put("configured", e.configured());
        m.put("experimental", e.experimental());
        m.put("servesFromEnglish", e.supports("en", lang));
        if (!e.configured()) {
            m.put("howToEnable", e.howToEnable());
        }
        return m;
    }

    @GetMapping("/status")
    public Map<String, Object> status() {
        Map<String, Object> m = new LinkedHashMap<>();
        List<Map<String, Object>> engines = new ArrayList<>();
        for (TranslateEngine e : chain.engines()) {
            Map<String, Object> x = new LinkedHashMap<>();
            x.put("id", e.id());
            x.put("label", e.label());
            x.put("configured", e.configured());
            x.put("experimental", e.experimental());
            if (!e.configured()) {
                x.put("howToEnable", e.howToEnable());
            }
            engines.add(x);
        }
        m.put("service", "coastal-language-service");
        m.put("status", "UP");
        m.put("engines", engines);
        Map<String, Object> ai = new LinkedHashMap<>();
        ai.put("framework", "Spring AI");
        ai.put("version", springAiVersion);
        ai.put("localAi", llm.describe());
        m.put("ai", ai);
        return m;
    }

    @PostMapping("/translate")
    public Map<String, Object> translate(@RequestBody Map<String, Object> req) {
        String text = str(req.get("text"));
        if (text.length() > maxChars) {
            throw new CoastalException(CoastalException.BAD_REQUEST, 413, "The text is " + text.length() + " characters (limit " + maxChars + ")", "Translate one page at a time.");
        }
        TranslationChain.Result r = chain.translate(text, str(req.get("source")), str(req.get("target")), str(req.get("engine")));
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("translation", r.translation());
        m.put("engine", r.engine());
        m.put("experimental", r.experimental());
        m.put("fallbackLanguage", r.fallbackLanguage());
        m.put("pivot", r.pivot());
        m.put("warnings", r.warnings());
        List<Map<String, Object>> at = new ArrayList<>();
        r.attempts().forEach(a -> {
            Map<String, Object> x = new LinkedHashMap<>();
            x.put("engine", a.engine());
            x.put("ok", a.ok());
            x.put("code", a.code());
            x.put("message", a.message());
            x.put("millis", a.millis());
            at.add(x);
        });
        m.put("attempts", at);
        return m;
    }

    /** Many pages at once: [{page, text}] translated in parallel (CompletableFuture + virtual threads); a failing page does not stop the others. */
    @PostMapping("/translate-batch")
    @SuppressWarnings("unchecked")
    public Map<String, Object> translateBatch(@RequestBody Map<String, Object> req) {
        Object raw = req.get("pages");
        if (!(raw instanceof List<?> list) || list.isEmpty()) {
            throw new CoastalException(CoastalException.BAD_REQUEST, 400, "There are no pages to translate", "Send {\"pages\": [{\"page\": 1, \"text\": \"...\"}], \"source\": \"kn\", \"target\": \"ta\"}.");
        }
        if (list.size() > maxBatchPages) {
            throw new CoastalException(CoastalException.BAD_REQUEST, 413, "Too many pages in one request (" + list.size() + ", limit " + maxBatchPages + ")", "Send the document in parts.");
        }
        List<BatchTranslator.PageIn> pages = new ArrayList<>();
        for (Object o : list) {
            if (!(o instanceof Map<?, ?> pm)) {
                throw new CoastalException(CoastalException.BAD_REQUEST, 400, "Every page must be an object with page and text", "");
            }
            Map<String, Object> page = (Map<String, Object>) pm;
            String text = str(page.get("text"));
            if (text.length() > maxChars) {
                throw new CoastalException(CoastalException.BAD_REQUEST, 413, "Page " + page.get("page") + " has " + text.length() + " characters (limit " + maxChars + ")", "");
            }
            int no = page.get("page") instanceof Number n ? n.intValue() : pages.size() + 1;
            pages.add(new BatchTranslator.PageIn(no, text));
        }
        long t0 = System.nanoTime();
        List<BatchTranslator.PageOut> out;
        try {
            out = batch.translatePages(pages, str(req.get("source")), str(req.get("target")), str(req.get("engine"))).orTimeout(batchTimeoutMs, TimeUnit.MILLISECONDS).join();
        } catch (CompletionException e) {
            if (e.getCause() instanceof TimeoutException) {
                throw new CoastalException(CoastalException.ENGINE_ERROR, 504, "The translation of the pages took longer than " + batchTimeoutMs / 1000 + " seconds", "Send fewer pages at once.");
            }
            if (e.getCause() instanceof CoastalException ce) {
                throw ce;
            }
            throw e;
        }
        List<Map<String, Object>> results = new ArrayList<>();
        for (BatchTranslator.PageOut p : out) {
            Map<String, Object> x = new LinkedHashMap<>();
            x.put("page", p.page());
            x.put("ok", p.ok());
            x.put("translation", p.translation());
            x.put("engine", p.engine());
            x.put("pivot", p.pivot());
            x.put("code", p.code());
            x.put("message", p.message());
            x.put("userGuidance", p.userGuidance());
            x.put("warnings", p.warnings());
            results.add(x);
        }
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("elapsedMs", (System.nanoTime() - t0) / 1_000_000);
        m.put("results", results);
        return m;
    }

    /** Every ordered pair of the 15 languages: which engines serve it now, which would once they have a key, whether it can go through English. */
    @GetMapping("/matrix")
    public Map<String, Object> matrix() {
        List<String> codes = new ArrayList<>(CoastalCatalog.EXISTING);
        CoastalCatalog.ALL.forEach(l -> codes.add(l.code()));
        List<Map<String, Object>> pairs = new ArrayList<>();
        int ready = 0;
        for (String from : codes) {
            for (String to : codes) {
                if (from.equals(to)) {
                    continue;
                }
                TranslationChain.Plan p = chain.plan(from, to);
                Map<String, Object> x = new LinkedHashMap<>();
                x.put("from", from);
                x.put("to", to);
                x.put("direct", p.direct());
                x.put("viaEnglish", p.pivot());
                x.put("needsKey", p.needsKey());
                x.put("ready", p.ready());
                if (p.ready()) {
                    ready++;
                }
                pairs.add(x);
            }
        }
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("languages", codes);
        m.put("pairs", pairs.size());
        m.put("ready", ready);
        m.put("matrix", pairs);
        return m;
    }

    @PostMapping("/script")
    public Map<String, Object> script(@RequestBody Map<String, Object> req) {
        String text = str(req.get("text"));
        String from = str(req.get("from")), to = str(req.get("to"));
        boolean digits = !Boolean.FALSE.equals(req.get("digits"));
        boolean dropVedic = !Boolean.FALSE.equals(req.get("dropVedic"));
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("text", IndicScript.convert(text, from, to, digits, dropVedic));
        m.put("from", from);
        m.put("to", to);
        return m;
    }

    @PostMapping("/detect")
    public Map<String, Object> detect(@RequestBody Map<String, Object> req) {
        String text = str(req.get("text"));
        IndicScript.Script s = IndicScript.detect(text);
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("script", s.name());
        if (s == IndicScript.Script.ARABIC) {
            ArabicScriptDetector.Result r = ArabicScriptDetector.detect(text);
            m.put("language", r.language());
            m.put("scores", Map.of("arabic", r.arabic(), "persian", r.persian(), "urdu", r.urdu(), "letters", r.letters()));
        }
        return m;
    }

    @GetMapping("/health")
    public Map<String, String> health() { return Map.of("status", "UP", "service", "coastal-language-service"); }

    @ExceptionHandler(CoastalException.class)
    public ResponseEntity<Map<String, Object>> onError(CoastalException e) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("code", e.getCode());
        m.put("error", e.getMessage());
        m.put("userGuidance", e.getGuidance());
        return ResponseEntity.status(e.getStatus()).body(m);
    }

    private static String str(Object o) { return o == null ? "" : String.valueOf(o); }
}
