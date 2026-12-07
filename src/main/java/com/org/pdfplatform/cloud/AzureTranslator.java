package com.org.pdfplatform.cloud;

import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Microsoft Azure AI Translator (v3). One HTTP call translates a whole BATCH of texts, which is why it is the highest-throughput engine here:
 * a page is a few pieces in one request. All ten app languages (kn ta te ml ur hi mr es fr en) use the same two-letter codes.
 */
@Component
public class AzureTranslator {

    public static final int MAX_ELEMENTS = 100;
    public static final int MAX_CHARS = 20_000;     // the service allows 50,000 per request; smaller requests parallelise better

    private final CloudHttp http;
    private final String key;
    private final String region;
    private final String endpoint;

    public AzureTranslator(CloudHttp http,
                           @Value("${cloud.azure.key:}") String key,
                           @Value("${cloud.azure.region:}") String region,
                           @Value("${cloud.azure.endpoint:https://api.cognitive.microsofttranslator.com}") String endpoint) {
        this.http = http;
        this.key = key == null ? "" : key.strip();
        this.region = region == null ? "" : region.strip();
        this.endpoint = endpoint.replaceAll("/+$", "");
    }

    public boolean enabled() { return !key.isEmpty(); }

    public static boolean supports(String code) {
        return code != null && List.of("kn", "ta", "te", "ml", "ur", "hi", "mr", "es", "fr", "en").contains(code);
    }

    /** Groups pieces into requests of at most MAX_ELEMENTS texts and MAX_CHARS characters, keeping order. */
    public static List<List<String>> batches(List<String> pieces) {
        List<List<String>> out = new ArrayList<>();
        List<String> cur = new ArrayList<>();
        int chars = 0;
        for (String p : pieces) {
            if (!cur.isEmpty() && (cur.size() >= MAX_ELEMENTS || chars + p.length() > MAX_CHARS)) {
                out.add(cur);
                cur = new ArrayList<>();
                chars = 0;
            }
            cur.add(p);
            chars += p.length();
        }
        if (!cur.isEmpty()) {
            out.add(cur);
        }
        return out;
    }

    /** One request. {@code from} may be null (Azure detects the language). Returns the translations in the same order. */
    public List<String> translateBatch(List<String> texts, String from, String to) {
        if (!enabled()) {
            throw new CloudException(CloudException.KEY_MISSING, 503, "Azure Translator has no key",
                    "Create a free Translator resource in the Azure portal, then set AZURE_TRANSLATOR_KEY (and AZURE_TRANSLATOR_REGION) and restart the app.");
        }
        String url = endpoint + "/translate?api-version=3.0&textType=plain&to=" + enc(to) + (from == null || from.isBlank() ? "" : "&from=" + enc(from));
        Map<String, String> headers = new LinkedHashMap<>();
        headers.put("Ocp-Apim-Subscription-Key", key);
        if (!region.isEmpty()) {
            headers.put("Ocp-Apim-Subscription-Region", region);
        }
        List<Map<String, String>> body = new ArrayList<>();
        for (String t : texts) {
            body.add(Map.of("Text", t));
        }
        JsonNode json = http.postJson("Azure Translator", URI.create(url), headers, body);
        if (json == null || !json.isArray() || json.size() != texts.size()) {
            throw new CloudException(CloudException.ENGINE_ERROR, 502, "Azure Translator answered in an unexpected shape", "Try again; if it repeats, check the Azure service status.");
        }
        List<String> out = new ArrayList<>(texts.size());
        for (JsonNode item : json) {
            String t = item.path("translations").path(0).path("text").asText(null);
            if (t == null) {
                throw new CloudException(CloudException.ENGINE_ERROR, 502, "Azure Translator returned an empty translation", "Try again.");
            }
            out.add(t);
        }
        return out;
    }

    private static String enc(String s) { return URLEncoder.encode(s, StandardCharsets.UTF_8); }
}
