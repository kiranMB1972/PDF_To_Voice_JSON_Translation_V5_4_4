package com.org.pdfplatform.cloud;

import org.springframework.beans.factory.DisposableBean;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Semaphore;

/**
 * The throughput engine. Why CompletableFuture on virtual threads (and not RabbitMQ) for translation and speech:
 * every call is network wait, not CPU, and a reader needs the NEXT page in well under a second - a message queue adds a broker, a hop and
 * a second process for no gain. So: every piece / batch / page becomes its own future, a semaphore keeps at most {@code maxParallel} cloud calls
 * in flight (the provider's rate limit is respected), and results are joined in order. RabbitMQ stays where it pays off: the long PDF analysis jobs.
 */
@Service
public class CloudPipeline implements DisposableBean {

    public static final String AZURE = "azure";
    public static final String SARVAM = "sarvam";

    public record Translation(String text, String engine, int pieces, String source, String target, boolean sameLanguage) { }

    public record PageIn(int page, String text) { }

    public record PageOut(int page, boolean ok, String translation, String code, String message, String guidance) { }

    private final AzureTranslator azure;
    private final SarvamClient sarvam;
    private final ExecutorService executor = Executors.newVirtualThreadPerTaskExecutor();
    private final Semaphore gate;
    private final int maxParallel;
    private final int maxChars;

    public CloudPipeline(AzureTranslator azure, SarvamClient sarvam,
                         @Value("${cloud.max-parallel:6}") int maxParallel,
                         @Value("${cloud.max-text-chars:60000}") int maxChars) {
        this.azure = azure;
        this.sarvam = sarvam;
        this.maxParallel = Math.max(1, maxParallel);
        this.maxChars = maxChars;
        this.gate = new Semaphore(this.maxParallel, true);
    }

    public int maxParallel() { return maxParallel; }

    public boolean enabled(String engine) {
        return AZURE.equals(engine) ? azure.enabled() : SARVAM.equals(engine) && sarvam.enabled();
    }

    public SarvamClient sarvam() { return sarvam; }

    /** Runs one cloud call while holding one of the {@code maxParallel} permits. */
    private <T> CompletableFuture<T> limited(java.util.function.Supplier<T> call) {
        return CompletableFuture.supplyAsync(() -> {
            try {
                gate.acquire();
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                throw new CloudException(CloudException.UNREACHABLE, 503, "The request was cancelled", "Press Play again.", e);
            }
            try {
                return call.get();
            } finally {
                gate.release();
            }
        }, executor);
    }

    public CompletableFuture<Translation> translateAsync(String engine, String text, String target, String source) {
        try {
            validate(engine, text, target);
        } catch (CloudException e) {
            return CompletableFuture.failedFuture(e);
        }
        if (source != null && source.equals(target)) {
            return CompletableFuture.completedFuture(new Translation(text, "none", 0, source, target, true));
        }
        String from = source == null || source.isBlank() ? null : source;
        if (AZURE.equals(engine)) {
            List<String> pieces = TextSplitter.split(text, 4000);
            List<List<String>> batches = AzureTranslator.batches(pieces);
            List<CompletableFuture<List<String>>> futures = new ArrayList<>();
            for (List<String> b : batches) {
                futures.add(limited(() -> azure.translateBatch(b, from, target)));
            }
            return join(futures).thenApply(parts -> {
                List<String> all = new ArrayList<>();
                parts.forEach(all::addAll);
                return new Translation(String.join("\n\n", all), AZURE, pieces.size(), from, target, false);
            });
        }
        List<String> pieces = TextSplitter.split(text, SarvamClient.MAX_TRANSLATE_CHARS);
        List<CompletableFuture<String>> futures = new ArrayList<>();
        for (String p : pieces) {
            futures.add(limited(() -> sarvam.translate(p, from, target)));
        }
        return join(futures).thenApply(parts -> new Translation(String.join("\n\n", parts), SARVAM, pieces.size(), from, target, false));
    }

    /** Many pages at once: every page is its own future (failures stay per page); the answer keeps the order of the request. */
    public CompletableFuture<List<PageOut>> translatePagesAsync(String engine, String target, String source, List<PageIn> pages) {
        List<CompletableFuture<PageOut>> futures = new ArrayList<>();
        for (PageIn p : pages) {
            futures.add(translateAsync(engine, p.text(), target, source).handle((t, ex) -> {
                if (ex == null) {
                    return new PageOut(p.page(), true, t.text(), null, null, null);
                }
                Throwable c = unwrap(ex);
                if (c instanceof CloudException ce) {
                    return new PageOut(p.page(), false, null, ce.getCode(), ce.getMessage(), ce.getGuidance());
                }
                return new PageOut(p.page(), false, null, CloudException.ENGINE_ERROR, String.valueOf(c.getMessage()), "Try again.");
            }));
        }
        return join(futures);
    }

    public CompletableFuture<SarvamClient.Audio> ttsAsync(String text, String lang, String speaker, double pace) {
        if (!sarvam.enabled()) {
            return CompletableFuture.failedFuture(new CloudException(CloudException.KEY_MISSING, 503, "Sarvam has no API key",
                    "Get a key at dashboard.sarvam.ai, set SARVAM_API_KEY and restart the app."));
        }
        return limited(() -> sarvam.tts(text, lang, speaker, pace));
    }

    private void validate(String engine, String text, String target) {
        if (text == null || text.isBlank()) {
            throw new CloudException(CloudException.BAD_REQUEST, 400, "There is no text to translate", "This page has no readable text.");
        }
        if (text.length() > maxChars) {
            throw new CloudException(CloudException.BAD_REQUEST, 413, "The text is " + text.length() + " characters (limit " + maxChars + ")", "Translate one page at a time.");
        }
        preflight(engine, target);
    }

    /** Engine known, language supported by it, key present - checked BEFORE any work is queued, so the person hears about it at once. */
    public void preflight(String engine, String target) {
        if (!AZURE.equals(engine) && !SARVAM.equals(engine)) {
            throw new CloudException(CloudException.UNSUPPORTED, 400, "Unknown cloud engine: " + engine, "Use azure or sarvam.");
        }
        if (AZURE.equals(engine) && !AzureTranslator.supports(target)) {
            throw new CloudException(CloudException.UNSUPPORTED, 400, "Azure Translator has no model for " + target, "Choose another language.");
        }
        if (SARVAM.equals(engine) && !SarvamClient.supportsTranslate(target)) {
            throw new CloudException(CloudException.UNSUPPORTED, 400, "Sarvam does not translate into " + target, "Choose Azure Translator for Spanish and French.");
        }
        if (!enabled(engine)) {
            throw AZURE.equals(engine)
                    ? new CloudException(CloudException.KEY_MISSING, 503, "Azure Translator has no key",
                    "Create a free Translator resource in the Azure portal, then set AZURE_TRANSLATOR_KEY (and AZURE_TRANSLATOR_REGION) and restart the app.")
                    : new CloudException(CloudException.KEY_MISSING, 503, "Sarvam has no API key",
                    "Get a key at dashboard.sarvam.ai, set SARVAM_API_KEY and restart the app.");
        }
    }

    private static Throwable unwrap(Throwable t) {
        while (t instanceof CompletionException && t.getCause() != null) {
            t = t.getCause();
        }
        return t;
    }

    /** allOf + collect in request order; the first failure completes the result exceptionally with the ORIGINAL exception. */
    private static <T> CompletableFuture<List<T>> join(List<CompletableFuture<T>> futures) {
        return CompletableFuture.allOf(futures.toArray(new CompletableFuture[0])).thenApply(v -> {
            List<T> out = new ArrayList<>(futures.size());
            for (CompletableFuture<T> f : futures) {
                out.add(f.join());
            }
            return out;
        });
    }

    @Override
    public void destroy() { executor.close(); }
}
