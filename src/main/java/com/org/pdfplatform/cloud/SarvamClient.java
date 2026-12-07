package com.org.pdfplatform.cloud;

import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Sarvam AI: Sarvam-Translate (text, best for Indian languages) and Bulbul v3 (text to speech, Indian voices).
 * Translate: kn ta te ml ur hi mr en. Bulbul v3 voices: kn ta te ml hi mr en (not Urdu, Spanish, French - those keep the Edge voices).
 */
@Component
public class SarvamClient {

    public static final int MAX_TRANSLATE_CHARS = 1800;      // sarvam-translate:v1 allows 2000 per request
    public static final int MAX_TTS_CHARS = 2500;            // bulbul:v3 limit

    /** Speakers that bulbul:v3 accepts (lower case). abhilash / karun / hitesh / anushka... belong to bulbul:v2 and are refused by v3 with HTTP 422. */
    private static final java.util.Set<String> V3_SPEAKERS = java.util.Set.of("shubh", "aditya", "ritu", "priya", "neha", "rahul", "pooja", "rohan", "simran", "kavya",
            "amit", "dev", "ishita", "shreya", "ratan", "varun", "manan", "sumit", "roopa", "kabir", "aayan", "ashutosh", "advait", "anand", "tanya", "tarun", "sunny",
            "mani", "gokul", "vijay", "shruti", "suhani", "mohit", "kavitha", "rehan", "soham", "rupali");

    public record Audio(String base64, String mime, String speaker, String language) { }

    private final CloudHttp http;
    private final String key;
    private final String base;
    private final String translateModel;
    private final String ttsModel;
    private final String defaultSpeaker;
    private final List<String> speakers;

    public SarvamClient(CloudHttp http,
                        @Value("${sarvam.api-key:}") String key,
                        @Value("${cloud.sarvam.base-url:https://api.sarvam.ai}") String base,
                        @Value("${cloud.sarvam.translate-model:sarvam-translate:v1}") String translateModel,
                        @Value("${cloud.sarvam.tts-model:bulbul:v3}") String ttsModel,
                        @Value("${cloud.sarvam.tts-speaker:priya}") String defaultSpeaker,
                        @Value("${cloud.sarvam.tts-speakers:priya,roopa,shubh,ritu,kavitha,aditya,amit,neha,pooja,rahul,ishita,shreya}") String speakers) {
        this.http = http;
        this.key = key == null ? "" : key.strip();
        this.base = base.replaceAll("/+$", "");
        this.translateModel = translateModel;
        this.ttsModel = ttsModel;
        this.defaultSpeaker = defaultSpeaker == null || !V3_SPEAKERS.contains(defaultSpeaker.strip().toLowerCase()) ? "shubh" : defaultSpeaker.strip().toLowerCase();
        List<String> list = new ArrayList<>();
        for (String s : speakers.split(",")) {
            String name = s.strip().toLowerCase();
            if (!name.isEmpty() && V3_SPEAKERS.contains(name) && !list.contains(name)) {     // a speaker bulbul:v3 does not know is dropped, never sent
                list.add(name);
            }
        }
        if (list.isEmpty()) {
            list.add("shubh");
        }
        this.speakers = List.copyOf(list);
    }

    public boolean enabled() { return !key.isEmpty(); }

    public List<String> speakers() { return speakers; }

    public String defaultSpeaker() { return defaultSpeaker; }

    private static String bcp47(String code) {
        return code == null ? null : switch (code) {
            case "kn" -> "kn-IN";
            case "ta" -> "ta-IN";
            case "te" -> "te-IN";
            case "ml" -> "ml-IN";
            case "hi" -> "hi-IN";
            case "mr" -> "mr-IN";
            case "ur" -> "ur-IN";
            case "en" -> "en-IN";
            default -> null;
        };
    }

    public static boolean supportsTranslate(String code) { return bcp47(code) != null; }

    public static boolean supportsTts(String code) { return code != null && List.of("kn", "ta", "te", "ml", "hi", "mr", "en").contains(code); }

    private Map<String, String> headers() {
        if (!enabled()) {
            throw new CloudException(CloudException.KEY_MISSING, 503, "Sarvam has no API key",
                    "Get a key at dashboard.sarvam.ai, set SARVAM_API_KEY and restart the app.");
        }
        Map<String, String> h = new LinkedHashMap<>();
        h.put("api-subscription-key", key);
        return h;
    }

    /** One translation request (text must be at most MAX_TRANSLATE_CHARS). {@code from} null/blank = automatic. */
    public String translate(String text, String from, String to) {
        String target = bcp47(to);
        if (target == null) {
            throw new CloudException(CloudException.UNSUPPORTED, 400, "Sarvam does not translate into " + to, "Choose Azure Translator for Spanish and French.");
        }
        String source = from == null || from.isBlank() ? "auto" : (bcp47(from) == null ? "auto" : bcp47(from));
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("input", text);
        body.put("source_language_code", source);
        body.put("target_language_code", target);
        body.put("model", translateModel);
        JsonNode json = http.postJson("Sarvam", URI.create(base + "/translate"), headers(), body);
        String t = json == null ? null : json.path("translated_text").asText(null);
        if (t == null || t.isBlank()) {
            throw new CloudException(CloudException.ENGINE_ERROR, 502, "Sarvam returned an empty translation", "Try again.");
        }
        return t;
    }

    /** Text to speech with Bulbul v3; returns a base64 WAV. */
    public Audio tts(String text, String lang, String speaker, double pace) {
        String target = supportsTts(lang) ? bcp47(lang) : null;
        if (target == null) {
            throw new CloudException(CloudException.UNSUPPORTED, 400, "Sarvam Bulbul has no voice for " + lang, "Urdu, Spanish and French use the free Edge Natural voices.");
        }
        if (text == null || text.isBlank() || text.length() > MAX_TTS_CHARS) {
            throw new CloudException(CloudException.BAD_REQUEST, 400, "The text for the voice must be 1 to " + MAX_TTS_CHARS + " characters", "Send it in smaller pieces.");
        }
        String wanted = speaker == null ? "" : speaker.strip().toLowerCase();
        String sp = V3_SPEAKERS.contains(wanted) ? wanted : defaultSpeaker;           // a stale or v2 name (abhilash, karun...) falls back to the default instead of HTTP 422
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("text", text);
        body.put("language_code", target);                                           // Sarvam's current /text-to-speech field (the translate call below keeps target_language_code)
        body.put("speaker", sp);
        body.put("model", ttsModel);
        body.put("pace", Math.max(0.5, Math.min(2.0, pace <= 0 ? 1.0 : pace)));
        JsonNode json = http.postJson("Sarvam", URI.create(base + "/text-to-speech"), headers(), body);
        StringBuilder audio = new StringBuilder();
        if (json != null) {
            for (JsonNode a : json.path("audios")) {
                audio.append(a.asText(""));
            }
        }
        if (audio.length() == 0) {
            throw new CloudException(CloudException.ENGINE_ERROR, 502, "Sarvam returned no audio", "Try again, or choose another speaker.");
        }
        return new Audio(audio.toString(), "audio/wav", sp, target);
    }
}
