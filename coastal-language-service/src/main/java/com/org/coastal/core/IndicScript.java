package com.org.coastal.core;

/**
 * Devanagari <-> Kannada script conversion (letter for letter - NOT translation). Sanskrit and Konkani are written in Devanagari in most books, but the
 * children of South Canara read the Kannada script: the same words, shown (and read by the Kannada voice) in the script they know.
 * Both blocks follow the same ISCII order, so most letters are a fixed distance apart; the few that differ are handled one by one.
 */
public final class IndicScript {

    private IndicScript() { }

    public enum Script { DEVANAGARI, KANNADA, ARABIC, LATIN, TIGALARI, OTHER }

    public static final int DEVA_START = 0x0900;
    public static final int KANNADA_START = 0x0C80;
    private static final int OFFSET = KANNADA_START - DEVA_START;

    public static boolean isDevanagari(int c) { return c >= 0x0900 && c <= 0x097F; }

    public static boolean isKannada(int c) { return c >= 0x0C80 && c <= 0x0CFF; }

    public static boolean isTigalari(int c) { return c >= 0x11380 && c <= 0x113FF; }

    public static boolean isArabicScript(int c) {
        return (c >= 0x0600 && c <= 0x06FF) || (c >= 0x0750 && c <= 0x077F) || (c >= 0xFB50 && c <= 0xFDFF) || (c >= 0xFE70 && c <= 0xFEFF);
    }

    /** The script most letters of the text are written in. */
    public static Script detect(String text) {
        int d = 0, k = 0, a = 0, l = 0, t = 0;
        if (text != null) {
            for (int i = 0; i < text.length(); ) {
                int c = text.codePointAt(i);
                i += Character.charCount(c);
                if (isDevanagari(c)) {
                    d++;
                } else if (isKannada(c)) {
                    k++;
                } else if (isArabicScript(c)) {
                    a++;
                } else if (isTigalari(c)) {
                    t++;
                } else if ((c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z')) {
                    l++;
                }
            }
        }
        int max = Math.max(Math.max(d, k), Math.max(Math.max(a, l), t));
        if (max == 0) {
            return Script.OTHER;
        }
        if (max == d) {
            return Script.DEVANAGARI;
        }
        if (max == k) {
            return Script.KANNADA;
        }
        if (max == a) {
            return Script.ARABIC;
        }
        if (max == t) {
            return Script.TIGALARI;
        }
        return Script.LATIN;
    }

    public static String devanagariToKannada(String text, boolean digits, boolean dropVedicMarks) {
        if (text == null || text.isEmpty()) {
            return text == null ? "" : text;
        }
        StringBuilder sb = new StringBuilder(text.length() + 8);
        for (int i = 0; i < text.length(); i++) {
            char c = text.charAt(i);
            if (c < 0x0900 || c > 0x097F) {
                sb.append(c);
                continue;
            }
            if (c >= 0x0966 && c <= 0x096F) {                                   // digits
                sb.append(digits ? (char) (c - 0x0966 + 0x0CE6) : c);
                continue;
            }
            switch (c) {
                case 0x0904 -> sb.append((char) 0x0C85);
                case 0x090D -> sb.append((char) 0x0C8E);                        // candra E -> short e
                case 0x0911 -> sb.append((char) 0x0C92);                        // candra O -> short o
                case 0x0929 -> sb.append((char) 0x0CA8);                        // NNNA -> NA
                case 0x0931 -> sb.append((char) 0x0CB0);                        // RRA -> RA
                case 0x0934 -> sb.append((char) 0x0CDE);                        // LLLA
                case 0x093C -> { /* nukta: dropped (the plain letter stays) */ }
                case 0x0945 -> sb.append((char) 0x0CC6);
                case 0x0949 -> sb.append((char) 0x0CCA);
                case 0x094E, 0x094F -> { /* Devanagari-only vowel signs */ }
                case 0x0950 -> sb.append((char) 0x0C93).append((char) 0x0C82);   // OM
                case 0x0951, 0x0952, 0x0953, 0x0954 -> {
                    if (!dropVedicMarks) {
                        sb.append(c);
                    }
                }
                case 0x0958 -> sb.append((char) 0x0C95);
                case 0x0959 -> sb.append((char) 0x0C96);
                case 0x095A -> sb.append((char) 0x0C97);
                case 0x095B -> sb.append((char) 0x0C9C);
                case 0x095C -> sb.append((char) 0x0CA1);
                case 0x095D -> sb.append((char) 0x0CA2);
                case 0x095E -> sb.append((char) 0x0CAB);
                case 0x095F -> sb.append((char) 0x0CAF);
                case 0x0964, 0x0965, 0x0970, 0x0971 -> sb.append(c);              // danda, double danda, abbreviation sign: same in both
                default -> sb.append((char) (c + OFFSET));
            }
        }
        return sb.toString();
    }

    public static String kannadaToDevanagari(String text, boolean digits) {
        if (text == null || text.isEmpty()) {
            return text == null ? "" : text;
        }
        StringBuilder sb = new StringBuilder(text.length() + 8);
        for (int i = 0; i < text.length(); i++) {
            char c = text.charAt(i);
            if (c < 0x0C80 || c > 0x0CFF) {
                sb.append(c);
                continue;
            }
            if (c >= 0x0CE6 && c <= 0x0CEF) {
                sb.append(digits ? (char) (c - 0x0CE6 + 0x0966) : c);
                continue;
            }
            switch (c) {
                case 0x0CBC -> sb.append((char) 0x093C);
                case 0x0CD5, 0x0CD6, 0x0CF1, 0x0CF2 -> { /* split vowel-sign halves and Vedic marks: no Devanagari counterpart */ }
                case 0x0CDE -> sb.append((char) 0x0934);
                case 0x0C8E -> sb.append((char) 0x090E);
                case 0x0C92 -> sb.append((char) 0x0912);
                case 0x0CC6 -> sb.append((char) 0x0946);
                case 0x0CCA -> sb.append((char) 0x094A);
                default -> {
                    if (c == 0x0C84 || c == 0x0C8D || c == 0x0C91 || c == 0x0CA9 || c == 0x0CB4 || c == 0x0CC5 || c == 0x0CC9 || c > 0x0CE3) {
                        sb.append(c);                                            // unassigned or not a letter: left as it is
                    } else {
                        sb.append((char) (c - OFFSET));
                    }
                }
            }
        }
        return sb.toString();
    }

    /** from / to: "deva" or "knda" (also "devanagari" / "kannada"). */
    public static String convert(String text, String from, String to, boolean digits, boolean dropVedicMarks) {
        String f = normal(from), t = normal(to);
        if (f.equals(t)) {
            return text == null ? "" : text;
        }
        if (f.equals("deva") && t.equals("knda")) {
            return devanagariToKannada(text, digits, dropVedicMarks);
        }
        if (f.equals("knda") && t.equals("deva")) {
            return kannadaToDevanagari(text, digits);
        }
        throw new CoastalException(CoastalException.UNSUPPORTED, 400, "Script conversion " + from + " -> " + to + " is not supported",
                "Use from/to = deva (Devanagari) or knda (Kannada).");
    }

    private static String normal(String s) {
        String v = s == null ? "" : s.trim().toLowerCase();
        if (v.startsWith("deva") || v.equals("hindi")) {
            return "deva";
        }
        if (v.startsWith("kan")) {
            return "knda";
        }
        return v;
    }
}
