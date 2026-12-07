package com.org.pdfplatform.legacy;

/**
 * V5.3.3.2 - repairs the text layer that some UNICODE Indian fonts leave in a PDF (seen in the KTBS 2026-27 Class 10 Science book, font NudiUni01e, InDesign):
 * every vowel sign is written twice and a broken character U+FFFD sits inside the words - "ಮುುನ್ನುು�ಡಿ" for ಮುನ್ನುಡಿ, "ತಮ್ಮಮ" for ತಮ್ಮ, "ಪೂ�ರ್ವವ" for ಪೂರ್ವ.
 * The reader, the translator and the voices then stumble on every word. Works for every Indian script of the 15 chips (Devanagari, Bengali / Odia, Gurmukhi,
 * Gujarati, Tamil, Telugu, Kannada, Malayalam - the blocks U+0900..U+0DFF all have the same layout):
 * <ol>
 *   <li>U+FFFD (a character the PDF could not name) is removed;</li>
 *   <li>a dependent vowel sign / anusvara / visarga written twice in a row is written once (Unicode never has two in a row - always safe);</li>
 *   <li>only when the page shows the doubling (at least 3 doubled signs): a conjunct letter written again right after it ("ಮ್ಮಮ" -> "ಮ್ಮ") is written once.</li>
 * </ol>
 * Ordinary text is returned unchanged (same object). Pure function, no state.
 */
public final class IndicTextRepair {

    private IndicTextRepair() { }

    private static boolean indic(char c) { return c >= 0x0900 && c <= 0x0DFF; }
    private static int off(char c) { return c & 0x7F; }
    private static boolean sign(char c) {
        if (!indic(c)) {
            return false;
        }
        int o = off(c);
        return (o >= 0x01 && o <= 0x03) || (o >= 0x3E && o <= 0x4C) || (o >= 0x55 && o <= 0x57) || o == 0x62 || o == 0x63;
    }
    private static boolean consonant(char c) { return indic(c) && off(c) >= 0x15 && off(c) <= 0x39; }
    private static boolean virama(char c) { return indic(c) && off(c) == 0x4D; }

    /** Number of doubled vowel signs - 0 for ordinary text. */
    public static int doubled(String s) {
        int n = 0;
        for (int i = 1; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == s.charAt(i - 1) && sign(c)) {
                n++;
            }
        }
        return n;
    }

    public static String repair(String s) {
        if (s == null || s.isEmpty()) {
            return s;
        }
        boolean hasBroken = s.indexOf('�') >= 0;
        String t = hasBroken ? s.replace("�", "") : s;
        int d = doubled(t);
        if (d == 0) {
            return hasBroken ? t : s;
        }
        boolean conjuncts = d >= 3;
        StringBuilder out = new StringBuilder(t.length());
        for (int i = 0; i < t.length(); i++) {
            char c = t.charAt(i);
            int n = out.length();
            if (n > 0 && c == out.charAt(n - 1) && sign(c)) {
                continue;                                                    // the second of two identical vowel signs
            }
            if (conjuncts && consonant(c) && n >= 2 && out.charAt(n - 1) == c && virama(out.charAt(n - 2))
                    && !(i + 1 < t.length() && (virama(t.charAt(i + 1)) || off(t.charAt(i + 1)) == 0x3C))) {
                continue;                                                    // "ಮ್ಮಮ" -> "ಮ್ಮ" (not when a new conjunct starts: "ಅಮ್ಮಮ್ಮ" stays)
            }
            out.append(c);
        }
        return out.toString();
    }
}
