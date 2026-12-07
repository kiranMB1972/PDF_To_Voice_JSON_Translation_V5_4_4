package com.org.coastal.engine;

import com.org.coastal.core.CoastalException;
import com.org.coastal.core.MiniJson;

import java.io.IOException;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;

/**
 * V5.3.0 - FREE online translator, no key, no account, no local AI: the public web endpoint of Google Translate (translate.googleapis.com, client=gtx).
 * It covers Tulu, Konkani, Sanskrit, Arabic and Persian (and the other languages of the app), so a page is no longer sent to a local AI that may not be running.
 * Honest limits: it is an unofficial, free endpoint without a service promise - Google may slow it down or change it; for a paid, guaranteed service use the Google
 * Cloud key (coastal.google.api-key) - that engine is tried first when a key exists. Switch off with coastal.gtx.enabled=false.
 */
public class GtxEngine implements TranslateEngine {

    private static final Map<String, String> CODES = Map.ofEntries(
            Map.entry("en", "en"), Map.entry("kn", "kn"), Map.entry("ta", "ta"), Map.entry("te", "te"), Map.entry("ml", "ml"), Map.entry("ur", "ur"),
            Map.entry("hi", "hi"), Map.entry("mr", "mr"), Map.entry("es", "es"), Map.entry("fr", "fr"), Map.entry("ar", "ar"), Map.entry("fa", "fa"),
            Map.entry("sa", "sa"), Map.entry("kok", "gom"), Map.entry("tcy", "tcy"));
    private final HttpPort http;
    private final String base;
    private final boolean on;

    public GtxEngine(HttpPort http, String baseUrl, boolean on) {
        this.http = http;
        this.base = (baseUrl == null || baseUrl.isBlank() ? "https://translate.googleapis.com/translate_a/single" : baseUrl).replaceAll("/+$", "");
        this.on = on;
    }

    @Override public String id() { return "gtx"; }

    @Override public String label() { return "Google Translate web (free, no key)"; }

    @Override public boolean configured() { return on; }

    @Override public String howToEnable() { return "Needs the internet only. On by default (coastal.gtx.enabled=true). Free and unofficial: for a guaranteed service add a Google Cloud key (coastal.google.api-key)."; }

    @Override public boolean supports(String from, String to) {
        return CODES.containsKey(to == null ? "" : to) && (Engines.auto(from) || CODES.containsKey(from));
    }

    @Override public int maxChars() { return 500; }

    @Override
    @SuppressWarnings("unchecked")
    public String translate(String text, String from, String to) {
        String sl = Engines.auto(from) ? "auto" : CODES.get(from);
        String url = base + "?client=gtx&dt=t&sl=" + sl + "&tl=" + CODES.get(to) + "&q=" + URLEncoder.encode(text, StandardCharsets.UTF_8);
        try {
            HttpPort.Response r = http.get(url, Map.of("User-Agent", "Mozilla/5.0"));
            Object json = Engines.checked("Google Translate web", r);
            Object segs = MiniJson.get(json, "0");
            StringBuilder sb = new StringBuilder();
            if (segs instanceof List<?> l) {
                for (Object s : l) { Object t = s instanceof List<?> sl2 && !sl2.isEmpty() ? sl2.get(0) : null; if (t instanceof String str) sb.append(str); }
            }
            if (sb.toString().isBlank()) {
                throw new CoastalException(CoastalException.ENGINE_ERROR, 502, "Google Translate web gave no translation", "Try again in a moment.");
            }
            return sb.toString();
        } catch (IOException e) {
            throw new CoastalException(CoastalException.UNREACHABLE, 503, "Google Translate web could not be reached", "Check the internet connection.");
        }
    }
}
