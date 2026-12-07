package com.org.pdfplatform.arebhashe;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * V5.2.5 - NEW microservice endpoint (its own controller, nothing existing changed).
 * Arebhashe (Are Bhashe, the Kannada dialect of Sullia in Dakshina Kannada and of Kodagu) has no machine translator and no voice anywhere
 * (not Edge, not Google, not Azure, not Sarvam). The reader therefore translates into KANNADA and then swaps words with the client's own
 * Arebhashe word list - config/arebhashe-glossary.properties, one line per word or phrase:   Kannada word = Arebhashe word
 * The file is read again whenever it changes (no restart). Longest phrases are swapped first. The Kannada voice reads the result.
 * <pre>GET /api/v1/arebhashe/glossary  ->  {count, file, entries:[[kannada, arebhashe], ...]}</pre>
 */
@RestController
@RequestMapping("/api/v1/arebhashe")
public class ArebhasheGlossaryController {

    private final Path file;
    private volatile long stamp = -1;
    private volatile List<String[]> cached = List.of();

    public ArebhasheGlossaryController(@Value("${arebhashe.glossary-file:config/arebhashe-glossary.properties}") String file) {
        this.file = Path.of(file);
    }

    @GetMapping("/glossary")
    public Map<String, Object> glossary() {
        List<String[]> e = entries();
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("count", e.size());
        out.put("file", file.toString().replace('\\', '/'));
        out.put("entries", e);
        return out;
    }

    synchronized List<String[]> entries() {
        try {
            long m = Files.exists(file) ? Files.getLastModifiedTime(file).toMillis() : 0;
            if (m != stamp) {
                cached = m == 0 ? List.of() : parse(Files.readString(file, StandardCharsets.UTF_8));
                stamp = m;
            }
        } catch (IOException e) {
            cached = List.of();
        }
        return cached;
    }

    /** "kannada = arebhashe" lines; # or ! starts a comment; longest Kannada side first so phrases win over single words. */
    static List<String[]> parse(String text) {
        List<String[]> out = new ArrayList<>();
        text.lines()
                .map(String::strip)
                .filter(l -> !l.isEmpty() && !l.startsWith("#") && !l.startsWith("!"))
                .map(l -> l.split("=", 2))
                .filter(p -> p.length == 2 && !p[0].isBlank() && !p[1].isBlank())
                .map(p -> new String[]{p[0].strip(), p[1].strip()})
                .sorted((a, b) -> Integer.compare(b[0].length(), a[0].length()))
                .forEach(out::add);
        return out;
    }
}
