package com.org.pdfplatform.translations;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * V4.4.4.2 - keeps the finished translation of a whole PDF on this PC, named after the uploaded file:
 * {@code <uploaded name>_<language>.txt} (the pages as plain text) and {@code <uploaded name>_<language>.json}, in
 * {@code language-models/saved-translations}. The page sends it once every page of the PDF is translated.
 */
@RestController
@RequestMapping("/api/v1/translations")
public class TranslationSaveController {

    private final Path folder;

    public TranslationSaveController(@Value("${app.saved-translations-dir:./language-models/saved-translations}") String dir) {
        this.folder = Paths.get(dir).toAbsolutePath().normalize();
    }

    @PostMapping("/save")
    public ResponseEntity<Map<String, Object>> save(@RequestBody Map<String, Object> body) {
        Map<String, Object> out = new LinkedHashMap<>();
        try {
            String base = safeName(stripExtension(String.valueOf(body.getOrDefault("fileName", "document"))));
            String lang = safeName(String.valueOf(body.getOrDefault("language", "xx")));
            Object pagesObj = body.get("pages");
            if (!(pagesObj instanceof List<?> pages) || pages.isEmpty()) {
                out.put("error", "No pages to save.");
                return ResponseEntity.badRequest().body(out);
            }
            StringBuilder txt = new StringBuilder();
            StringBuilder json = new StringBuilder("{\"file\":\"").append(esc(base)).append("\",\"language\":\"").append(esc(lang)).append("\",\"pages\":[");
            boolean first = true;
            for (Object o : pages) {
                if (!(o instanceof Map<?, ?> m)) {
                    continue;
                }
                String text = String.valueOf(m.get("text") == null ? "" : m.get("text"));
                Object pg = m.get("page");
                txt.append("--- Page ").append(pg).append(" ---\n").append(text).append("\n\n");
                json.append(first ? "" : ",").append("{\"page\":").append(pg instanceof Number n ? n.intValue() : 0).append(",\"text\":\"").append(esc(text)).append("\"}");
                first = false;
            }
            json.append("]}");
            Files.createDirectories(folder);
            String stem = base + "_" + lang;
            Files.writeString(folder.resolve(stem + ".txt"), txt.toString(), StandardCharsets.UTF_8);
            Files.writeString(folder.resolve(stem + ".json"), json.toString(), StandardCharsets.UTF_8);
            out.put("savedAs", stem + ".txt");
            out.put("folder", folder.toString());
            return ResponseEntity.ok(out);
        } catch (IOException | RuntimeException e) {
            out.put("error", "The translation could not be saved: " + e.getClass().getSimpleName());
            return ResponseEntity.status(500).body(out);
        }
    }

    static String stripExtension(String n) {
        int slash = Math.max(n.lastIndexOf('/'), n.lastIndexOf('\\'));
        String f = slash >= 0 ? n.substring(slash + 1) : n;
        int dot = f.lastIndexOf('.');
        return dot > 0 ? f.substring(0, dot) : f;
    }

    /** Letters (any script), digits, dash, underscore, dot and space only - nothing that can leave the folder. */
    static String safeName(String n) {
        String s = n.replaceAll("[^\\p{L}\\p{N}._ -]", "_").replaceAll("\\.{2,}", "_").strip();
        if (s.isEmpty()) {
            s = "document";
        }
        return s.length() > 120 ? s.substring(0, 120) : s;
    }

    private static String esc(String s) {
        StringBuilder b = new StringBuilder();
        for (char c : s.toCharArray()) {
            switch (c) {
                case '"' -> b.append("\\\"");
                case '\\' -> b.append("\\\\");
                case '\n' -> b.append("\\n");
                case '\r' -> b.append("\\r");
                case '\t' -> b.append("\\t");
                default -> {
                    if (c < 0x20) {
                        b.append(String.format("\\u%04x", (int) c));
                    } else {
                        b.append(c);
                    }
                }
            }
        }
        return b.toString();
    }
}
