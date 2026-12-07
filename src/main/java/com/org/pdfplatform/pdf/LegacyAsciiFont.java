package com.org.pdfplatform.pdf;

/**
 * V4.4.4.4.2 - text layers of old Hindi / Marathi / Kannada fonts that type ORDINARY KEYBOARD characters.
 * Many Karnataka text books (and other Indian books) were typeset with fonts such as Shree-Dev, Kruti Dev or Nudi:
 * the PDF's text layer then holds "aIH$a", "nmR²>", "{h§Xr", "H$mo" instead of the real letters. That text is plain ASCII, so the
 * older junk check (which looks for strange Indic / private-use characters) let it through: it was taken for ENGLISH, "translated"
 * as English and read aloud - the junk the child heard in a foreign English accent in the middle of Hindi text.
 * <p>
 * Real English never looks like this: symbols INSIDE words ($ | { } ^ ~ § ² ¡ © ¥ « ± ...) and capitals in the middle of a
 * lower-case word (aIH, OrdZ, nmR). A page (or a line) where many words look like that is a legacy-font text layer.
 * Programming text (foo_bar, camelCase) is protected: underscores do not count and camelCase alone is not enough.
 */
public final class LegacyAsciiFont {

    /** Symbols that sit INSIDE a word only in legacy-font text (letters on both sides, or a letter before and the word ends). */
    private static final String MID = "$|{}^`~\\¡¢£¤¥¦§¨©ª«¬®¯°±²³"
            + "´µ¶·¸¹º»¼½¾¿×÷ÐÞþðÿ>";

    /** Spanish opens questions and exclamations with these - normal, not junk. */
    private static final String SPANISH_OPEN = "\u00A1\u00BF";

    private LegacyAsciiFont() { }

    /** 0..1: the share of the words that look like a legacy-font text layer. */
    public static double score(String text) {
        int[] r = counts(text);
        return r[0] == 0 ? 0 : (r[1] + r[2] * 0.5) / r[0];
    }

    /** A whole page: enough words and a clear legacy signal. */
    public static boolean looksLegacy(String text) {
        int[] r = counts(text);
        return r[0] >= 12 && r[1] >= 0.08 * r[0] && (r[1] + r[2] * 0.5) / r[0] >= 0.18;
    }

    /** One line (stricter: a line needs more evidence than a page). */
    public static boolean lineLooksLegacy(String line) {
        int[] r = counts(line);
        return r[0] >= 4 && r[1] >= 2 && (r[1] + r[2] * 0.5) / r[0] >= 0.3;
    }

    /** [words with letters, words with a symbol inside, words with a capital in the middle] */
    static int[] counts(String text) {
        int words = 0, mid = 0, caps = 0;
        if (text == null) {
            return new int[]{0, 0, 0};
        }
        for (String w : text.split("\\s+")) {
            if (w.length() < 2 || w.indexOf('@') >= 0 || w.startsWith("http")) {
                continue;
            }
            boolean letter = false;
            for (int i = 0; i < w.length(); i++) {
                if (isLetter(w.charAt(i))) { letter = true; break; }
            }
            if (!letter) {
                continue;
            }
            words++;
            if (symbolInside(w)) {
                mid++;
            } else if (capInside(w)) {
                caps++;
            }
        }
        return new int[]{words, mid, caps};
    }

    private static boolean isLetter(char c) {
        return (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z');
    }

    private static boolean symbolInside(String w) {
        for (int i = 1; i < w.length(); i++) {
            char c = w.charAt(i);
            if (MID.indexOf(c) >= 0 && isLetter(w.charAt(i - 1))) {
                return true;                                                  // "H$mo", "nmR²>", "aIH$a"
            }
            if (MID.indexOf(c) >= 0 && i + 1 < w.length() && isLetter(w.charAt(i + 1)) && i > 0 && !(i == 1 && SPANISH_OPEN.indexOf(w.charAt(0)) >= 0)) {
                return true;
            }
        }
        char f = w.charAt(0);
        return MID.indexOf(f) >= 0 && f != '>' && f != '$' && SPANISH_OPEN.indexOf(f) < 0 && w.length() > 2 && isLetter(w.charAt(1));       // "{h§Xr", "_yë" (not "$5" or "> quote")
    }

    private static boolean capInside(String w) {
        for (int i = 1; i + 1 < w.length(); i++) {
            char a = w.charAt(i - 1), b = w.charAt(i), c = w.charAt(i + 1);
            if (a >= 'a' && a <= 'z' && b >= 'A' && b <= 'Z' && c >= 'a' && c <= 'z' && i >= 2 && w.charAt(i - 2) >= 'a' && w.charAt(i - 2) <= 'z') {
                return false;                                                 // "JavaScript", "McDonald": a proper camelCase word - not counted
            }
            if (a >= 'a' && a <= 'z' && b >= 'A' && b <= 'Z') {
                return true;                                                  // "aIH", "OrdZ", "nmR", "Xÿa"
            }
        }
        return false;
    }
}
