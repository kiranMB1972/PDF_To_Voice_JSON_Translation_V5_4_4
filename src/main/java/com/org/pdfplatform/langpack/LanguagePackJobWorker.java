package com.org.pdfplatform.langpack;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.org.pdfplatform.jobs.JobProgress;
import com.org.pdfplatform.jobs.JobProgressWorker;
import com.org.pdfplatform.lang.LangServiceException;
import com.org.pdfplatform.lang.LanguageGateway;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Semaphore;
import java.util.function.Consumer;

/**
 * V4.4.2 - "Get every language ready" on the SERVER side (job type LANGUAGE_PACKS; carried by RabbitMQ when it is on, by the in-app queue otherwise).
 * For every language the Language Service is asked to check one short sentence: that loads the language's dictionary (the slow first use - up to a
 * second for the 140,000-word lists) BEFORE a child needs it, and the status answer tells which picture-reading (OCR) language data is installed.
 * All languages are warmed in parallel on virtual threads (CompletableFuture), at most {@code parallel} at a time; each finished language is appended
 * to the job's {@link JobProgress}, so the page fills its language chips one by one. The requests travel exactly like every other Language Service
 * request: straight HTTP, through Kong (lang.service.url = http://kong:8000/lang) or over the RabbitMQ worker queues (lang.transport=rabbit).
 * Nothing here translates or speaks: the translation and voice code is untouched.
 */
public class LanguagePackJobWorker implements JobProgressWorker {

    public static final String TYPE = "LANGUAGE_PACKS";

    /** App language code -> Tesseract (OCR) language data name. */
    static final Map<String, String> OCR_CODES = Map.of("kn", "kan", "ta", "tam", "te", "tel", "ml", "mal", "ur", "urd",
            "hi", "hin", "mr", "mar", "en", "eng", "es", "spa", "fr", "fra");

    /** One short, real sentence per language: checking it makes the Language Service load that language's dictionary. */
    static final Map<String, String> SAMPLES = Map.of(
            "kn", "\u0CA8\u0CAE\u0CB8\u0CCD\u0C95\u0CBE\u0CB0", "ta", "\u0BB5\u0BA3\u0B95\u0BCD\u0B95\u0BAE\u0BCD", "te", "\u0C28\u0C2E\u0C38\u0C4D\u0C15\u0C3E\u0C30\u0C02",
            "ml", "\u0D28\u0D2E\u0D38\u0D4D\u0D15\u0D3E\u0D30\u0D02", "ur", "\u0622\u062F\u0627\u0628", "hi", "\u0928\u092E\u0938\u094D\u0924\u0947",
            "mr", "\u0928\u092E\u0938\u094D\u0915\u093E\u0930", "en", "Hello children", "es", "Hola", "fr", "Bonjour");

    private final LanguageGateway gateway;
    private final int parallel;
    private final ObjectMapper mapper = new ObjectMapper();

    public LanguagePackJobWorker(LanguageGateway gateway, int parallel) {
        this.gateway = gateway;
        this.parallel = Math.max(1, parallel);
    }

    @Override
    public Object run(String fileName, byte[] data, Consumer<Object> progress) throws Exception {
        List<String> langs = new ArrayList<>();
        for (JsonNode n : mapper.readTree(data).path("langs")) {
            String code = n.asText("");
            if (SAMPLES.containsKey(code) && !langs.contains(code)) langs.add(code);
        }
        JobProgress jp = new JobProgress(langs.size());
        progress.accept(jp);                                      // visible to the page from the first poll on

        Set<String> ocrInstalled = new HashSet<>();
        try {
            for (JsonNode n : gateway.status().path("ocr").path("languages")) ocrInstalled.add(n.asText());
        } catch (LangServiceException e) {                         // the service is not there: say so once per language, without knocking ten more times
            for (String l : langs) jp.add(failed(l, e.getCode(), e.getMessage(), e.getGuidance()), false);
            return jp;
        }

        Semaphore gate = new Semaphore(parallel);
        try (ExecutorService pool = Executors.newVirtualThreadPerTaskExecutor()) {
            List<CompletableFuture<Void>> all = new ArrayList<>();
            for (String l : langs) {
                all.add(CompletableFuture.runAsync(() -> {
                    Map<String, Object> item = warm(l, ocrInstalled, gate);
                    jp.add(item, Boolean.TRUE.equals(item.get("ok")));          // appended the moment THIS language is ready
                }, pool));
            }
            CompletableFuture.allOf(all.toArray(new CompletableFuture[0])).join();
        }
        return jp;                                                 // DONE: the job controller serves it through the same ?since slices
    }

    private Map<String, Object> warm(String lang, Set<String> ocrInstalled, Semaphore gate) {
        try {
            gate.acquire();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return failed(lang, "LANG_SERVICE_ERROR", "The warm-up was cancelled", "Try again.");
        }
        long t0 = System.nanoTime();
        try {
            Map<String, Object> body = new LinkedHashMap<>();
            body.put("lang", lang);
            body.put("text", SAMPLES.get(lang));
            body.put("suggestions", 0);
            JsonNode r = gateway.post("/spell", body);
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("lang", lang);
            m.put("ok", true);
            m.put("dictionary", true);
            m.put("ocr", ocrInstalled.contains(OCR_CODES.get(lang)));
            m.put("millis", (System.nanoTime() - t0) / 1_000_000);
            if (r != null && r.has("checked")) m.put("checked", r.get("checked").asInt());
            return m;
        } catch (LangServiceException e) {
            return failed(lang, e.getCode(), e.getMessage(), e.getGuidance());
        } catch (RuntimeException e) {
            return failed(lang, "LANG_SERVICE_ERROR", String.valueOf(e.getMessage()), "Look at the language service log.");
        } finally {
            gate.release();
        }
    }

    private static Map<String, Object> failed(String lang, String code, String message, String guidance) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("lang", lang);
        m.put("ok", false);
        m.put("code", code);
        m.put("error", message);
        m.put("userGuidance", guidance == null ? "" : guidance);
        return m;
    }
}
