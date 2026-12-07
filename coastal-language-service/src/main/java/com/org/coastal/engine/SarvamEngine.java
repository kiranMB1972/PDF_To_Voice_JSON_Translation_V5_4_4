package com.org.coastal.engine;

import com.org.coastal.core.CoastalException;
import com.org.coastal.core.MiniJson;

import java.util.LinkedHashMap;
import java.util.Map;

/** Sarvam-Translate (sarvam-translate:v1): all 22 scheduled Indian languages - here Sanskrit (sa-IN) and Konkani (kok-IN) with the languages the app already has. */
public class SarvamEngine implements TranslateEngine {

    private static final Map<String, String> CODES = Map.ofEntries(
            Map.entry("en", "en-IN"), Map.entry("kn", "kn-IN"), Map.entry("ta", "ta-IN"), Map.entry("te", "te-IN"), Map.entry("ml", "ml-IN"),
            Map.entry("ur", "ur-IN"), Map.entry("hi", "hi-IN"), Map.entry("mr", "mr-IN"), Map.entry("sa", "sa-IN"), Map.entry("kok", "kok-IN"));

    private final HttpPort http;
    private final String key;
    private final String base;
    private final String model;

    public SarvamEngine(HttpPort http, String key, String baseUrl, String model) {
        this.http = http;
        this.key = key == null ? "" : key.strip();
        this.base = (baseUrl == null || baseUrl.isBlank() ? "https://api.sarvam.ai" : baseUrl).replaceAll("/+$", "");
        this.model = model == null || model.isBlank() ? "sarvam-translate:v1" : model;
    }

    @Override public String id() { return "sarvam"; }

    @Override public String label() { return "Sarvam Translate (Sanskrit, Konkani)"; }

    @Override public boolean configured() { return !key.isEmpty(); }

    @Override public String howToEnable() { return "Put sarvam.api-key=YOUR_KEY in config/cloud-secret.properties (key from dashboard.sarvam.ai) and restart."; }

    @Override public boolean supports(String from, String to) { return CODES.containsKey(to) && (Engines.auto(from) || CODES.containsKey(from)); }

    @Override public int maxChars() { return 1800; }

    @Override
    public String translate(String text, String from, String to) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("input", text);
        body.put("source_language_code", Engines.auto(from) ? "auto" : CODES.get(from));
        body.put("target_language_code", CODES.get(to));
        body.put("model", model);
        Map<String, String> h = new LinkedHashMap<>();
        h.put("api-subscription-key", key);
        Object json = Engines.postJson(http, "Sarvam", base + "/translate", h, body, 60000);
        String t = MiniJson.text(json, "translated_text");
        if (t == null || t.isBlank()) {
            throw new CoastalException(CoastalException.ENGINE_ERROR, 502, "Sarvam returned an empty translation", "Try again.");
        }
        return t;
    }
}
