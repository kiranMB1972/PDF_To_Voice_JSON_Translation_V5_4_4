package com.org.coastal.engine;

import com.org.coastal.core.CoastalException;
import com.org.coastal.core.MiniJson;

import java.util.List;
import java.util.Map;
import java.util.LinkedHashMap;
import java.util.Set;

/** Azure AI Translator v3: Arabic (ar), Persian (fa) and Konkani (gom) are in its language list; Tulu and Sanskrit are not (checked in the Microsoft language-support table). */
public class AzureEngine implements TranslateEngine {

    private static final Set<String> SAME = Set.of("en", "kn", "ta", "te", "ml", "ur", "hi", "mr", "es", "fr", "ar", "fa");

    private final HttpPort http;
    private final String key;
    private final String region;
    private final String endpoint;

    public AzureEngine(HttpPort http, String key, String region, String endpoint) {
        this.http = http;
        this.key = key == null ? "" : key.strip();
        this.region = region == null ? "" : region.strip();
        this.endpoint = (endpoint == null || endpoint.isBlank() ? "https://api.cognitive.microsofttranslator.com" : endpoint).replaceAll("/+$", "");
    }

    static String code(String c) { return "kok".equals(c) ? "gom" : SAME.contains(c) ? c : null; }

    @Override public String id() { return "azure"; }

    @Override public String label() { return "Azure AI Translator (Arabic, Persian, Konkani)"; }

    @Override public boolean configured() { return !key.isEmpty(); }

    @Override public String howToEnable() { return "Put cloud.azure.key=... and cloud.azure.region=... in config/cloud-secret.properties (free Translator resource in the Azure portal) and restart."; }

    @Override public boolean supports(String from, String to) { return code(to) != null && (Engines.auto(from) || code(from) != null); }

    @Override public int maxChars() { return 4000; }

    @Override
    public String translate(String text, String from, String to) {
        String url = endpoint + "/translate?api-version=3.0" + (Engines.auto(from) ? "" : "&from=" + code(from)) + "&to=" + code(to);
        Map<String, String> h = new LinkedHashMap<>();
        h.put("Ocp-Apim-Subscription-Key", key);
        if (!region.isEmpty()) {
            h.put("Ocp-Apim-Subscription-Region", region);
        }
        Object json = Engines.postJson(http, "Azure Translator", url, h, List.of(Map.of("Text", text)), 60000);
        String t = MiniJson.text(json, "0", "translations", "0", "text");
        if (t == null || t.isBlank()) {
            throw new CoastalException(CoastalException.ENGINE_ERROR, 502, "Azure Translator returned an empty translation", "Try again.");
        }
        return t;
    }
}
