package com.org.coastal.core;

import java.util.List;
import java.util.Map;
import java.util.Optional;

public final class CoastalCatalog {

    private CoastalCatalog() { }

    /** Codes of the languages the main application already has; they are used as the other side of a translation. */
    public static final List<String> EXISTING = List.of("en", "kn", "ta", "te", "ml", "ur", "hi", "mr", "es", "fr");

    public static final List<CoastalLanguage> ALL = List.of(
            new CoastalLanguage("tcy", "Tulu", "\u0CA4\u0CC1\u0CB3\u0CC1", false, "knda", List.of("knda", "tigalari"),
                    List.of(new CoastalLanguage.VoiceOption("knda", "kn-IN", "Kannada (India) voice - Tulu is written in the Kannada script and shares its sounds", true)),
                    List.of("custom", "google", "gtx"),          // V5.3.0: free online translator instead of the local AI (Ollama)
                    "No free translation service covers Tulu reliably: Google Translate has it on the web (June 2024); the Cloud API list is checked live. "
                            + "Tulu-Tigalari (Unicode 16, 2024) is not used for reading: no Edge voice or common font reads it."),
            new CoastalLanguage("sa", "Sanskrit", "\u0938\u0902\u0938\u094D\u0915\u0943\u0924\u092E\u094D", false, "knda", List.of("deva", "knda"),
                    List.of(new CoastalLanguage.VoiceOption("knda", "kn-IN", "Kannada (India) voice, Kannada script (keeps the final -a of Sanskrit words)", true),
                            new CoastalLanguage.VoiceOption("deva", "hi-IN", "Hindi (India) voice, Devanagari (Hindi drops some final -a sounds)", true)),
                    List.of("sarvam", "google", "gtx", "mymemory"),            // V5.2.0: the free online fallback comes after the local AI
                    "No Edge voice speaks Sanskrit; the nearest Indian voices are used."),
            new CoastalLanguage("kok", "Konkani", "\u0C95\u0CCA\u0C82\u0C95\u0CA3\u0CBF", false, "knda", List.of("knda", "deva"),
                    List.of(new CoastalLanguage.VoiceOption("knda", "kn-IN", "Kannada (India) voice, Kannada script (the script of Konkani in South Canara)", true),
                            new CoastalLanguage.VoiceOption("deva", "mr-IN", "Marathi (India) voice, Devanagari (the script of Goa Konkani)", true)),
                    List.of("sarvam", "azure", "google", "gtx"),
                    "No Edge voice speaks Konkani; the nearest Indian voices are used."),
            new CoastalLanguage("ar", "Arabic", "\u0627\u0644\u0639\u0631\u0628\u064A\u0629", true, "arab", List.of("arab"),
                    List.of(new CoastalLanguage.VoiceOption("arab", "ur-IN", "Urdu (India) voice - the Indian-accent voice that reads the Arabic script", true)),
                    List.of("azure", "google", "gtx"),
                    "Indian accent only: the Urdu (India) voice reads Arabic letters with Indian sounds. It is not a tajweed / Quran recitation voice."),
            new CoastalLanguage("fa", "Persian", "\u0641\u0627\u0631\u0633\u06CC", true, "arab", List.of("arab"),
                    List.of(new CoastalLanguage.VoiceOption("arab", "ur-IN", "Urdu (India) voice - the Indian-accent voice that reads the Perso-Arabic script", true)),
                    List.of("azure", "google", "gtx"),
                    "Indian accent only: the Urdu (India) voice reads Persian letters with Indian sounds."));

    private static final Map<String, CoastalLanguage> BY_CODE = Map.of(
            "tcy", ALL.get(0), "sa", ALL.get(1), "kok", ALL.get(2), "ar", ALL.get(3), "fa", ALL.get(4));

    public static Optional<CoastalLanguage> find(String code) {
        return code == null ? Optional.empty() : Optional.ofNullable(BY_CODE.get(code.trim().toLowerCase()));
    }

    public static boolean isCoastal(String code) { return find(code).isPresent(); }

    /** Every code this service can translate to or from. */
    public static boolean known(String code) { return isCoastal(code) || (code != null && EXISTING.contains(code.trim().toLowerCase())); }

    public static String englishName(String code) {
        Optional<CoastalLanguage> c = find(code);
        if (c.isPresent()) {
            return c.get().englishName();
        }
        return switch (code == null ? "" : code) {
            case "en" -> "English";
            case "kn" -> "Kannada";
            case "ta" -> "Tamil";
            case "te" -> "Telugu";
            case "ml" -> "Malayalam";
            case "ur" -> "Urdu";
            case "hi" -> "Hindi";
            case "mr" -> "Marathi";
            case "es" -> "Spanish";
            case "fr" -> "French";
            default -> String.valueOf(code);
        };
    }
}
