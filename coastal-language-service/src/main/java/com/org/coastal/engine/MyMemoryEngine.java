package com.org.coastal.engine;

import com.org.coastal.core.CoastalException;
import com.org.coastal.core.MiniJson;

import java.io.IOException;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.Set;

/**
 * V5.2.0 - the free ONLINE fallback for Sanskrit (needs no key and no account): MyMemory (api.mymemory.translated.net).
 * It is tried only AFTER the local AI (Ollama) in the chain, and only for Sanskrit. A free daily limit applies (about 50,000 characters a day),
 * a piece may be at most 500 characters, and the quality of Sanskrit is a best effort - every answer is marked experimental so a teacher checks it.
 */
public class MyMemoryEngine implements TranslateEngine {

    private static final Set<String> CODES = Set.of("en", "kn", "ta", "te", "ml", "ur", "hi", "mr", "es", "fr", "ar", "fa", "sa");
    private final HttpPort http;
    private final String base;
    private final boolean on;

    public MyMemoryEngine(HttpPort http, String baseUrl, boolean on) {
        this.http = http;
        this.base = (baseUrl == null || baseUrl.isBlank() ? "https://api.mymemory.translated.net/get" : baseUrl).replaceAll("/+$", "");
        this.on = on;
    }

    private static String code(String c) {
        if (c == null || !CODES.contains(c)) {
            return null;
        }
        return "sa".equals(c) ? "sa-IN" : c;
    }

    @Override public String id() { return "mymemory"; }

    @Override public String label() { return "MyMemory (free online, Sanskrit fallback)"; }

    @Override public boolean configured() { return on; }

    @Override public String howToEnable() { return "Needs the internet. Switch it on with coastal.mymemory.enabled=true (it is on by default); the free limit is about 50,000 characters a day."; }

    /** Sanskrit pairs only: this engine is the last online resort for that language, not a general translator. */
    @Override public boolean supports(String from, String to) {
        boolean sa = "sa".equals(to) || "sa".equals(from);
        return sa && code(to) != null && !Engines.auto(from) && code(from) != null;
    }

    @Override public int maxChars() { return 450; }

    @Override public boolean experimental() { return true; }

    @Override
    public String translate(String text, String from, String to) {
        String pair = URLEncoder.encode(code(from) + "|" + code(to), StandardCharsets.UTF_8);
        String url = base + "?q=" + URLEncoder.encode(text, StandardCharsets.UTF_8) + "&langpair=" + pair;
        try {
            HttpPort.Response r = http.get(url, Map.of());
            Object json = Engines.checked("MyMemory", r);
            String t = MiniJson.text(json, "responseData", "translatedText");
            if (t == null || t.isBlank() || t.toUpperCase().contains("MYMEMORY WARNING")) {
                throw new CoastalException(CoastalException.ENGINE_ERROR, 502, "MyMemory gave no translation (the free daily limit may be used up)", "Try again tomorrow or use the local AI (Ollama).");
            }
            return t;
        } catch (IOException e) {
            throw new CoastalException(CoastalException.ENGINE_ERROR, 502, "MyMemory could not be reached", "Check the internet connection.");
        }
    }
}
