package com.org.coastal.engine;

import com.org.coastal.core.CoastalException;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.Executor;
import java.util.concurrent.Semaphore;

/**
 * Many pages at once. Every page is its own CompletableFuture on a virtual-thread executor (translation is network wait, not CPU); a semaphore keeps at most
 * {@code maxParallel} engine calls in flight so a provider's rate limit is respected; one failing page never fails the others; the answer keeps the order of the request.
 */
public final class BatchTranslator {

    public record PageIn(int page, String text) { }

    public record PageOut(int page, boolean ok, String translation, String engine, boolean pivot, String code, String message, String userGuidance, List<String> warnings) { }

    private final TranslationChain chain;
    private final Executor executor;
    private final int maxParallel;

    public BatchTranslator(TranslationChain chain, Executor executor, int maxParallel) {
        this.chain = chain;
        this.executor = executor;
        this.maxParallel = Math.max(1, maxParallel);
    }

    public CompletableFuture<List<PageOut>> translatePages(List<PageIn> pages, String from, String to, String preferred) {
        Semaphore gate = new Semaphore(maxParallel, true);
        List<CompletableFuture<PageOut>> futures = new ArrayList<>(pages.size());
        for (PageIn p : pages) {
            futures.add(CompletableFuture.supplyAsync(() -> {
                try {
                    gate.acquire();
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                    return new PageOut(p.page(), false, null, null, false, CoastalException.UNREACHABLE, "The request was cancelled", "Try again.", List.of());
                }
                try {
                    TranslationChain.Result r = chain.translate(p.text(), from, to, preferred);
                    return new PageOut(p.page(), true, r.translation(), r.engine(), r.pivot(), "", "", "", r.warnings());
                } catch (CoastalException e) {
                    return new PageOut(p.page(), false, null, null, false, e.getCode(), e.getMessage(), e.getGuidance(), List.of());
                } catch (RuntimeException e) {
                    return new PageOut(p.page(), false, null, null, false, CoastalException.ENGINE_ERROR, "Unexpected: " + e.getClass().getSimpleName(), "Try again.", List.of());
                } finally {
                    gate.release();
                }
            }, executor));
        }
        return CompletableFuture.allOf(futures.toArray(new CompletableFuture[0])).thenApply(v -> {
            List<PageOut> out = new ArrayList<>(futures.size());
            for (CompletableFuture<PageOut> f : futures) {
                out.add(f.join());
            }
            return out;
        });
    }
}
