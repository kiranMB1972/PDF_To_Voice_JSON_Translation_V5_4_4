package com.org.pdfplatform.humanvoice;

import org.springframework.stereotype.Service;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;

/**
 * V5.3.1 - NEW (its own service, its own controller female). Feminine narration (prayers, temples, churches, mosques, school): warm, melodic - a question rises, an exclamation lifts, the voice moves a little from sentence to sentence.
 * Edge's speech engine takes only speed, pitch and volume (no SSML), so the human feel is made the way a narrator does it: a speed that suits the language, the voice's own natural pitch,
 * a breath between sentences and a shaped rise and fall. Non-blocking the DARCL robot way: every call returns a CompletableFuture; the planning is a Stream pipeline.
 * The page keeps its own built-in copy of these profiles (js/v531-human-voice.js) and uses it when this service does not answer.
 */
@Service
public class FemaleVoiceService {

    private static final HumanVoicePlanner.Shape SHAPE = new HumanVoicePlanner.Shape(0.015, 0.04, 0.05, 0.0, 0);
    private static final Map<String, VoiceProfile> PROFILES = build();

    private static Map<String, VoiceProfile> build() {
        Map<String, VoiceProfile> m = new LinkedHashMap<>();
        put(m, "all", 0.90, 1.00, 230, 1.1);
        put(m, "es", 0.90, 1.00, 250, 1.3, "Elvira", "Ximena");
        put(m, "fr", 0.90, 1.00, 270, 1.3, "Denise", "Eloise");
        put(m, "ar", 0.82, 1.00, 330, 1.2, "Zariyah", "Salma", "Fatima");
        put(m, "fa", 0.84, 1.00, 330, 1.2, "Dilara");
        put(m, "ur", 0.84, 1.00, 330, 1.2, "Gul", "Uzma");
        put(m, "hi", 0.88, 1.00, 260, 1.2, "Swara");
        put(m, "mr", 0.88, 1.00, 260, 1.2, "Aarohi");
        put(m, "kn", 0.88, 1.00, 260, 1.2, "Sapna");
        put(m, "ta", 0.87, 1.00, 260, 1.2, "Pallavi");
        put(m, "te", 0.88, 1.00, 260, 1.2, "Shruti");
        put(m, "ml", 0.86, 1.00, 280, 1.2, "Sobhana");
        put(m, "sa", 0.82, 0.99, 400, 1.3, "Swara");
        // V5.3.3.3 (owner, 4 Dec 2026: Tulu / Konkani read "in a hurry") - slower, a longer breath. Was: rate 0.88, gap 260
        put(m, "tcy", 0.80, 1.00, 330, 1.2, "Sapna");
        put(m, "kok", 0.80, 1.00, 330, 1.2, "Sapna");
        put(m, "en", 0.92, 1.00, 220, 1.0, "Neerja");
        return m;
    }

    private static void put(Map<String, VoiceProfile> m, String lang, double rate, double pitch, int gap, double e, String... voices) {
        m.put(lang, new VoiceProfile(lang, "female", rate, pitch, gap, e, List.of(voices)));
    }

    /** All the profiles, keyed by language code. */
    public CompletableFuture<Map<String, VoiceProfile>> profiles() { return CompletableFuture.completedFuture(PROFILES); }

    /** One language ("es-ES" and "es" are the same); an unknown language gets "all". */
    public CompletableFuture<VoiceProfile> profile(String lang) { return CompletableFuture.completedFuture(PROFILES.get(HumanVoicePlanner.key(lang, PROFILES))); }

    /** The text as sentences with a speed / pitch multiplier and a breath for each (off the web thread). */
    public CompletableFuture<List<VoicePiece>> plan(String text, String lang) {
        return CompletableFuture.supplyAsync(() -> HumanVoicePlanner.plan(text, PROFILES.get(HumanVoicePlanner.key(lang, PROFILES)), SHAPE));
    }
}
