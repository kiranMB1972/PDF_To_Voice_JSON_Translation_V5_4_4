package com.org.pdfplatform.controller;

import com.org.pdfplatform.edition.EditionConfig;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.Map;

/** V4.4.4.4.2 - tells the page which edition this runnable is (School, Elders, Youth, General ...): which Audience modes and narrator Styles it offers. */
@RestController
public class EditionController {

    private final EditionConfig edition;

    private final String wordsFile;

    public EditionController(EditionConfig edition, @org.springframework.beans.factory.annotation.Value("${app.edition.blocked-words-file:config/blocked-words.txt}") String wordsFile) {
        this.edition = edition;
        this.wordsFile = wordsFile;
    }

    /** The admin's own blocked-word list (config/blocked-words.txt next to the JAR, any language, one word per line) - the page's Audience filter reads it too. */
    @GetMapping(value = "/config/blocked-words.txt", produces = MediaType.TEXT_PLAIN_VALUE + ";charset=UTF-8")
    public String blockedWords() throws java.io.IOException {
        java.nio.file.Path f = java.nio.file.Path.of(wordsFile);
        return java.nio.file.Files.isRegularFile(f) ? java.nio.file.Files.readString(f, java.nio.charset.StandardCharsets.UTF_8) : "";
    }

    @GetMapping("/api/v1/edition")
    public Map<String, Object> edition() {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("name", edition.name());
        m.put("audiences", edition.audiences());
        m.put("defaultAudience", edition.defaultAudience());
        m.put("forceFilter", edition.forceFilter());
        m.put("styles", edition.styles());
        m.put("defaultStyle", edition.defaultStyle());
        return m;
    }
}
