package com.org.coastal.engine;

import com.org.coastal.core.CoastalException;
import com.org.coastal.core.MiniJson;

import java.io.IOException;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Google Cloud Translation (Basic, v2) with an API key; it has a monthly free quota (check the amount on your Google Cloud billing page).
 * Arabic, Persian, Sanskrit and Konkani (gom) are in Google's language list. Tulu: Google Translate on the web has it (June 2024); whether
 * the Cloud API lists it is asked from the API itself ({@code GET /languages}) and cached - Tulu is used only when the answer says "tcy".
 */
public class GoogleEngine implements TranslateEngine {

    private static final Set<String> FIXED = Set.of("en", "kn", "ta", "te", "ml", "ur", "hi", "mr", "es", "fr", "ar", "fa", "sa");
    private static final long RETRY_DISCOVERY_MS = 10 * 60 * 1000L;

    private final HttpPort http;
    private final String key;
    private final String base;
    private volatile Set<String> discovered;
    private volatile long failedAt;

    public GoogleEngine(HttpPort http, String key, String baseUrl) {
        this.http = http;
        this.key = key == null ? "" : key.strip();
        this.base = (baseUrl == null || baseUrl.isBlank() ? "https://translation.googleapis.com/language/translate/v2" : baseUrl).replaceAll("/+$", "");
    }

    /** The codes the API lists (empty when it could not be asked). */
    Set<String> discover() {
        Set<String> d = discovered;
        if (d != null) {
            return d;
        }
        if (failedAt != 0 && System.currentTimeMillis() - failedAt < RETRY_DISCOVERY_MS) {
            return Set.of();
        }
        try {
            HttpPort.Response r = http.get(base + "/languages?key=" + key, Map.of());
            Object json = Engines.checked("Google Translation", r);
            Set<String> out = new HashSet<>();
            Object langs = MiniJson.get(json, "data", "languages");
            if (langs instanceof List<?> l) {
                for (Object o : l) {
                    String c = MiniJson.text(o, "language");
                    if (c != null) {
                        out.add(c.toLowerCase());
                    }
                }
            }
            discovered = out;
            return out;
        } catch (IOException | CoastalException e) {
            failedAt = System.currentTimeMillis();
            return Set.of();
        }
    }

    private String code(String c) {
        if (c == null) {
            return null;
        }
        if ("kok".equals(c)) {
            return "gom";
        }
        if ("tcy".equals(c)) {
            return configured() && discover().contains("tcy") ? "tcy" : null;
        }
        return FIXED.contains(c) ? c : null;
    }

    @Override public String id() { return "google"; }

    @Override public String label() { return "Google Cloud Translation (all five)"; }

    @Override public boolean configured() { return !key.isEmpty(); }

    @Override public String howToEnable() { return "Create an API key for 'Cloud Translation API' in Google Cloud, put coastal.google.api-key=YOUR_KEY in config/cloud-secret.properties and restart."; }

    @Override public boolean supports(String from, String to) { return code(to) != null && (Engines.auto(from) || code(from) != null); }

    @Override public int maxChars() { return 4000; }

    @Override
    public String translate(String text, String from, String to) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("q", text);
        if (!Engines.auto(from)) {
            body.put("source", code(from));
        }
        body.put("target", code(to));
        body.put("format", "text");
        Object json = Engines.postJson(http, "Google Translation", base + "?key=" + key, Map.of(), body, 60000);
        String t = MiniJson.text(json, "data", "translations", "0", "translatedText");
        if (t == null || t.isBlank()) {
            throw new CoastalException(CoastalException.ENGINE_ERROR, 502, "Google Translation returned an empty translation", "Try again.");
        }
        return t;
    }
}
