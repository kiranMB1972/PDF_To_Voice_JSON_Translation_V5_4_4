package com.org.pdfplatform.legacy;

import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.stream.Collectors;

/**
 * V5.3.1 - NEW service (own endpoint {@code /api/v1/legacy/shreedev}): converts old-font Shree-Dev text (Shree Lipi 0706 / 0707 / 0709E, the font of the government Sanskrit books)
 * into Unicode Devanagari. The reader (PdfReaderModel) calls {@link ShreeDevConverter} directly for every page it reads; this service is the same conversion as a robot-callable
 * microservice (DARCL, the language hub, a teacher's script, a test): non-blocking, many texts at once, each converted in parallel - a Stream pipeline, no loops.
 */
@Service
public class ShreeDevService {

    /** One text -> Unicode Devanagari (plain English lines inside it are kept). */
    public CompletableFuture<String> convert(String legacy) {
        return CompletableFuture.supplyAsync(() -> ShreeDevConverter.convert(legacy));
    }

    /** Many pages at once, same order. A page that does not look like old-font text comes back unchanged. */
    public CompletableFuture<List<String>> convertPages(List<String> pages) {
        return CompletableFuture.supplyAsync(() -> pages.parallelStream().map(p -> ShreeDevConverter.convertible(p) ? ShreeDevConverter.convert(p) : p).collect(Collectors.toList()));
    }

    /** Is this text an old-font page that can be converted (and how much of it became Devanagari)? */
    public CompletableFuture<Map<String, Object>> check(String text) {
        return CompletableFuture.supplyAsync(() -> {
            boolean ok = ShreeDevConverter.convertible(text);
            return Map.<String, Object>of("shreeDev", ok, "converted", ok ? ShreeDevConverter.convert(text) : "");
        });
    }
}
