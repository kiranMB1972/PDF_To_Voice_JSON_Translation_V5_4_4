package com.org.lang.web;

import com.org.lang.ai.ProofreadService;
import com.org.lang.dict.DictionaryRegistry;
import com.org.lang.ocr.OcrEnsemble;
import com.org.lang.ocr.TesseractOcr;
import com.org.lang.spell.SpellService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionException;
import java.util.concurrent.Executor;
import java.util.concurrent.Executors;
import java.util.concurrent.Semaphore;

/**
 * The Language Service REST API (behind Kong at /lang/...): dictionary, spell check, stems, suggestions, OCR (reading a page image) and proofreading.
 * Everything runs on virtual threads; OCR (a CPU-heavy external process) is limited by a gate so a burst of pages cannot starve the machine.
 */
@RestController
@RequestMapping("/api/v1/lang")
public class LangController {

    public record SpellRequest(String lang, String text, Integer suggestions) { }
    public record WordRequest(String lang, String word, Integer max) { }
    public record ProofreadRequest(String lang, String text, Boolean ai) { }

    private static final int MAX_TEXT = 200_000, MAX_IMAGE = 25 * 1024 * 1024;

    private final DictionaryRegistry dictionaries;
    private final SpellService spell;
    private final TesseractOcr ocr;
    private final ProofreadService proofreader;
    private final Executor pool = Executors.newVirtualThreadPerTaskExecutor();
    private final Semaphore ocrGate;
    private final boolean rabbit;

    public LangController(DictionaryRegistry dictionaries, SpellService spell, TesseractOcr ocr, ProofreadService proofreader,
                          @Value("${lang.ocr.max-parallel:2}") int ocrParallel, @Value("${lang.rabbit.enabled:false}") boolean rabbit) {
        this.dictionaries = dictionaries;
        this.spell = spell;
        this.ocr = ocr;
        this.proofreader = proofreader;
        this.ocrGate = new Semaphore(Math.max(1, ocrParallel), true);
        this.rabbit = rabbit;
    }

    private static String lang(String l) {
        if (l == null || !DictionaryRegistry.LANGUAGES.containsKey(l)) {
            throw new LangException("LANG_UNSUPPORTED", 400, "Unknown language '" + l + "'", "Use one of: " + DictionaryRegistry.LANGUAGES.keySet());
        }
        return l;
    }

    private static String text(String t) {
        if (t == null || t.isBlank()) throw new LangException("LANG_NO_TEXT", 400, "There is no text", "Send the text in the \"text\" field.");
        if (t.length() > MAX_TEXT) throw new LangException("LANG_TOO_LONG", 413, "The text is " + t.length() + " characters (limit " + MAX_TEXT + ")", "Send one page at a time.");
        return t;
    }

    @GetMapping("/status")
    public Map<String, Object> status() {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("service", "language-service");
        m.put("dictionaries", dictionaries.info());
        List<String> installed = ocr.installedLanguages();
        m.put("ocr", Map.of("available", !installed.isEmpty(), "languages", installed, "maxParallel", ocrGate.availablePermits()));
        m.put("ai", Map.of("enabled", proofreader.aiAvailable()));
        m.put("rabbit", Map.of("enabled", rabbit));
        return m;
    }

    @PostMapping("/spell")
    public CompletableFuture<SpellService.Result> spell(@RequestBody SpellRequest r) {
        String l = lang(r.lang()), t = text(r.text());
        return CompletableFuture.supplyAsync(() -> spell.check(l, t, r.suggestions() == null ? 3 : Math.max(0, Math.min(8, r.suggestions()))), pool);
    }

    @PostMapping("/stems")
    public Map<String, Object> stems(@RequestBody WordRequest r) {
        return Map.of("lang", lang(r.lang()), "word", r.word(), "known", spell.hitRate(lang(r.lang()), r.word()) == 1.0, "stems", spell.stems(lang(r.lang()), r.word()));
    }

    @PostMapping("/suggest")
    public Map<String, Object> suggest(@RequestBody WordRequest r) {
        return Map.of("lang", lang(r.lang()), "word", r.word(), "suggestions", spell.suggest(lang(r.lang()), r.word(), r.max() == null ? 6 : Math.min(12, r.max())));
    }

    @PostMapping("/proofread")
    public CompletableFuture<Map<String, Object>> proofread(@RequestBody ProofreadRequest r) {
        String l = lang(r.lang()), t = text(r.text());
        return CompletableFuture.supplyAsync(() -> proofreader.proofread(l, t, r.ai() == null || r.ai()), pool);
    }

    /** Body = the image bytes (PNG / JPEG). lang = kn, ta ... or a Tesseract string such as kan+eng. */
    @PostMapping("/ocr")
    public CompletableFuture<Map<String, Object>> ocr(@RequestParam(defaultValue = "en") String lang, @RequestParam(defaultValue = "3") int psm, @RequestParam(defaultValue = "true") boolean boost, @RequestBody byte[] image) {
        if (image == null || image.length == 0) throw new LangException("OCR_BAD_IMAGE", 400, "There is no image", "Send the page image as the request body.");
        if (image.length > MAX_IMAGE) throw new LangException("OCR_TOO_BIG", 413, "The image is larger than 25 MB", "Render the page at a lower resolution.");
        return CompletableFuture.supplyAsync(() -> {
            try {
                ocrGate.acquire();
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                throw new LangException("OCR_FAILED", 503, "The reading was cancelled", "Try again.");
            }
            try {
                TesseractOcr.Result first = ocr.read(image, lang, psm);                  // the plain reading (fast path: a clean page stops here)
                String code0 = first.lang().split("\\+")[0];
                String dictLang = TesseractOcr.CODES.entrySet().stream().filter(e -> e.getValue().equals(code0)).map(Map.Entry::getKey).findFirst().orElse(null);
                // V4.4.4.4.4: when the plain reading is not real language (coloured / outlined letters on a busy picture) it is read again in other views, the dictionary picks the winner
                OcrEnsemble.Outcome won = new OcrEnsemble((png, p) -> ocr.read(png, lang, p).text(),
                        t -> dictLang == null ? Double.NaN : spell.hitRate(dictLang, t), 6).run(image, psm, boost, first.text());
                TesseractOcr.Result res = new TesseractOcr.Result(won.text(), first.lang(), first.millis(), won.text().length());
                String check = TesseractOcr.CODES.entrySet().stream().filter(e -> e.getValue().equals(res.lang().split("\\+")[0])).map(Map.Entry::getKey).findFirst().orElse(null);
                Map<String, Object> m = new LinkedHashMap<>();
                String clean = com.org.lang.ocr.OcrText.clean(res.text());        // V4.4.4.4.4: only reading text - no grid / mark / symbol / noise that a picture without text produces
                // V5.3.3.3: THE MEANING GATE - every line is judged by the dictionary of the picture's language(s) + English (offline, this service's own
                // dictionaries); lines that are not language (drawings, tracing dots, stray letters) are never shown, translated or spoken. See OcrMeaning.
                List<String> dictLangs = new java.util.ArrayList<>();
                for (String part : res.lang().split("\\+")) {
                    TesseractOcr.CODES.entrySet().stream().filter(e -> e.getValue().equals(part)).map(Map.Entry::getKey).findFirst().ifPresent(dictLangs::add);
                }
                com.org.lang.ocr.OcrMeaning.Report gate = com.org.lang.ocr.OcrMeaning.filter(clean, dictLangs,
                        (dl, w) -> dictionaries.supports(dl) ? spell.hitRate(dl, w) > 0.5 : null);
                clean = gate.text();
                m.put("meaningGate", Map.of("linesIn", gate.linesIn(), "linesKept", gate.linesKept(), "dropped", gate.dropped().size()));
                m.put("text", clean);
                m.put("rawCharacters", res.characters());
                m.put("lang", res.lang());
                m.put("view", won.view());                                           // which picture view gave the text ("original" = the picture as it is)
                m.put("boosted", won.boosted());
                m.put("attempts", won.attempts().size());
                m.put("millis", res.millis());
                m.put("characters", res.characters());
                if (check != null && !res.text().isBlank()) m.put("dictionaryHitRate", spell.hitRate(check, res.text()));     // how much of it is real language
                Object hit = m.get("dictionaryHitRate");
                m.put("textInPicture", clean.codePoints().filter(Character::isLetter).count() >= 15 && (hit == null || ((Number) hit).doubleValue() >= 0.15));   // false: the picture holds no readable text (photo, drawing, grid)
                return m;
            } finally {
                ocrGate.release();
            }
        }, pool);
    }

    @ExceptionHandler(LangException.class)
    public ResponseEntity<Map<String, Object>> handle(LangException e) { return body(e.code(), e.status(), e.getMessage(), e.guidance()); }

    @ExceptionHandler(TesseractOcr.OcrException.class)
    public ResponseEntity<Map<String, Object>> handle(TesseractOcr.OcrException e) {
        int status = switch (e.code()) { case "OCR_BAD_LANGUAGE", "OCR_BAD_IMAGE" -> 400; case "OCR_LANGUAGE_MISSING" -> 422; case "OCR_TIMEOUT" -> 504; default -> 503; };
        String how = switch (e.code()) {
            case "OCR_LANGUAGE_MISSING" -> "Install the Tesseract language data (for example tesseract-ocr-kan) and restart the service.";
            case "OCR_UNAVAILABLE" -> "Windows: close the application and start it again with Run_All.bat (or scripts\\Application_run_jar.bat) - the PC check installs Tesseract and the language data by itself (internet needed once). Linux: apt-get install tesseract-ocr tesseract-ocr-kan. Or use the Docker image of this service, which has it.";
            case "OCR_TIMEOUT" -> "Try a lower resolution or a smaller page.";
            default -> "Check the image and try again.";
        };
        return body(e.code(), status, e.getMessage(), how);
    }

    @ExceptionHandler(CompletionException.class)
    public ResponseEntity<Map<String, Object>> handle(CompletionException e) {
        if (e.getCause() instanceof LangException l) return handle(l);
        if (e.getCause() instanceof TesseractOcr.OcrException o) return handle(o);
        return body("LANG_ERROR", 500, String.valueOf(e.getCause()), "Try again.");
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<Map<String, Object>> handle(IllegalArgumentException e) { return body("LANG_UNSUPPORTED", 400, e.getMessage(), "Use one of: " + DictionaryRegistry.LANGUAGES.keySet()); }

    static ResponseEntity<Map<String, Object>> body(String code, int status, String message, String guidance) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("code", code);
        m.put("error", message);
        m.put("userGuidance", guidance);
        return ResponseEntity.status(status).body(m);
    }
}
