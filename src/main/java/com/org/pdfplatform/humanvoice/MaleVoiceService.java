package com.org.pdfplatform.humanvoice;

import org.springframework.stereotype.Service;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;

/**
 * V5.3.1 - NEW (its own service, its own controller male). Masculine narration: commanding and human - lower and slower than the voice's default, a firm falling tone at every full stop, a small rise on a question, a longer authoritative breath after a sentence.
 * Edge's speech engine takes only speed, pitch and volume (no SSML), so the human feel is made the way a narrator does it: a speed that suits the language, the voice's own natural pitch,
 * a breath between sentences and a shaped rise and fall. Non-blocking the DARCL robot way: every call returns a CompletableFuture; the planning is a Stream pipeline.
 * The page keeps its own built-in copy of these profiles (js/v531-human-voice.js) and uses it when this service does not answer.
 */
@Service
public class MaleVoiceService {

    private static final HumanVoicePlanner.Shape SHAPE = new HumanVoicePlanner.Shape(0.008, 0.02, 0.02, 0.025, 60);
    private static final Map<String, VoiceProfile> PROFILES = build();

    private static Map<String, VoiceProfile> build() {
        Map<String, VoiceProfile> m = new LinkedHashMap<>();
        put(m, "all", 0.86, 0.93, 280, 0.9);
        put(m, "es", 0.86, 0.93, 300, 1.0, "Alvaro");
        put(m, "fr", 0.86, 0.93, 320, 1.0, "Henri");
        put(m, "ar", 0.80, 0.92, 380, 0.9, "Hamed", "Shakir");
        put(m, "fa", 0.82, 0.92, 380, 0.9, "Farid");
        put(m, "ur", 0.82, 0.92, 380, 0.9, "Salman", "Asad");
        put(m, "hi", 0.85, 0.93, 300, 0.9, "Madhur");
        put(m, "mr", 0.85, 0.93, 300, 0.9, "Manohar");
        put(m, "kn", 0.85, 0.93, 300, 0.9, "Gagan");
        put(m, "ta", 0.84, 0.93, 300, 0.9, "Valluvar");
        put(m, "te", 0.85, 0.93, 300, 0.9, "Mohan");
        put(m, "ml", 0.83, 0.93, 320, 0.9, "Midhun");
        put(m, "sa", 0.80, 0.92, 450, 1.0, "Madhur");
        // V5.3.3.3: Tulu / Konkani slower - was rate 0.85, gap 300
        put(m, "tcy", 0.78, 0.93, 370, 0.9, "Gagan");
        put(m, "kok", 0.78, 0.93, 370, 0.9, "Gagan");
        put(m, "en", 0.88, 0.95, 260, 0.9, "Prabhat");
        return m;
    }

    private static void put(Map<String, VoiceProfile> m, String lang, double rate, double pitch, int gap, double e, String... voices) {
        m.put(lang, new VoiceProfile(lang, "male", rate, pitch, gap, e, List.of(voices)));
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
