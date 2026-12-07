package com.org.coastal.engine;

import com.org.coastal.core.CoastalException;
import com.org.coastal.core.MiniJson;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;

/**
 * A plug for YOUR OWN translation service for a language no public service covers well - meant for Tulu: a school / university can host an
 * English-Tulu or Kannada-Tulu model (for example the research model of the open "Tulu-NMT" project, or the Mangalore University Kannada-Tulu corpus models)
 * behind a small web address. Contract:  POST {url}  {"text": "...", "source": "en", "target": "tcy"}  ->  {"translation": "..."}.
 */
public class CustomHttpEngine implements TranslateEngine {

    private final HttpPort http;
    private final String url;
    private final Set<String> languages;

    public CustomHttpEngine(HttpPort http, String url, Set<String> languages) {
        this.http = http;
        this.url = url == null ? "" : url.strip();
        this.languages = languages == null ? Set.of("tcy") : languages;
    }

    @Override public String id() { return "custom"; }

    @Override public String label() { return "Your own Tulu translation service"; }

    @Override public boolean configured() { return !url.isEmpty(); }

    @Override public String howToEnable() { return "Host a translation service and set coastal.custom.url=http://... (POST {text,source,target} -> {translation}) in config/cloud-secret.properties."; }

    @Override public boolean supports(String from, String to) { return languages.contains(to) || languages.contains(from); }

    @Override public int maxChars() { return 1500; }

    @Override
    public String translate(String text, String from, String to) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("text", text);
        body.put("source", Engines.auto(from) ? "auto" : from);
        body.put("target", to);
        Object json = Engines.postJson(http, "Your translation service", url, Map.of(), body, 120000);
        String t = MiniJson.text(json, "translation");
        if (t == null || t.isBlank()) {
            throw new CoastalException(CoastalException.ENGINE_ERROR, 502, "Your translation service returned no \"translation\"", "It must answer {\"translation\": \"...\"}.");
        }
        return t;
    }
}
