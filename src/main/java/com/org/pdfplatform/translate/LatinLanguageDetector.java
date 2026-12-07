package com.org.pdfplatform.translate;

import java.util.Locale;
import java.util.Set;

/**
 * Latin-script text: English, Spanish or French? Counted from common function words and a few letters (n-tilde, inverted marks -> Spanish;
 * c-cedilla, oe, guillemets -> French). Only a clear majority wins; anything unclear stays English (the earlier behaviour).
 * Pure Java, no dictionary files.
 */
public final class LatinLanguageDetector {

    private LatinLanguageDetector() { }

    private static final Set<String> EN = Set.of("the", "and", "of", "to", "is", "in", "that", "for", "with", "are", "this", "was", "it", "on", "as", "be", "have", "we", "you",
            "they", "from", "but", "not", "will", "can", "our", "their", "what", "which", "children", "today");
    private static final Set<String> ES = Set.of("el", "los", "las", "que", "y", "una", "por", "con", "para", "es", "del", "se", "su", "al", "como", "pero", "son", "muy", "hoy",
            "nos", "est\u00E1", "est\u00E1n", "tambi\u00E9n", "donde", "porque", "sobre", "debemos", "tenemos", "ni\u00F1os", "buenos", "d\u00EDas", "m\u00E1s", "sin", "entre");
    private static final Set<String> FR = Set.of("le", "les", "des", "du", "et", "est", "une", "pour", "dans", "qui", "pas", "nous", "vous", "sont", "avec", "aux", "ce", "cette",
            "ces", "\u00EAtre", "tr\u00E8s", "mais", "o\u00F9", "bonjour", "enfants", "aujourd", "devons", "sur", "sans", "comme", "leur", "ont");

    /** @return "en", "es" or "fr" */
    public static String detect(String text) {
        if (text == null || text.isBlank()) {
            return "en";
        }
        String t = text.toLowerCase(Locale.ROOT);
        int en = 0, es = 0, fr = 0, tokens = 0;
        for (String w : t.split("[^\\p{L}]+")) {
            if (w.isEmpty()) {
                continue;
            }
            tokens++;
            if (EN.contains(w)) {
                en++;
            }
            if (ES.contains(w)) {
                es++;
            }
            if (FR.contains(w)) {
                fr++;
            }
        }
        for (int i = 0; i < t.length(); i++) {
            char c = t.charAt(i);
            if (c == '\u00F1' || c == '\u00BF' || c == '\u00A1') {
                es += 2;
            } else if (c == '\u00E7' || c == '\u0153' || c == '\u00AB' || c == '\u00BB') {
                fr += 2;
            }
        }
        if (tokens < 8) {
            return "en";
        }
        if (es >= 3 && es > fr && es >= en * 1.5) {
            return "es";
        }
        if (fr >= 3 && fr > es && fr >= en * 1.5) {
            return "fr";
        }
        return "en";
    }
}
