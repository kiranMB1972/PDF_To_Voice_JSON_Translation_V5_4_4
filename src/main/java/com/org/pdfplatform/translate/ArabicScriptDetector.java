package com.org.pdfplatform.translate;

/**
 * The main app's detector sees an Arabic-script PDF and says "Urdu". This tells Arabic, Persian (Farsi) and Urdu apart from letters only
 * (no dictionary, no network): Urdu has letters the others lack, Arabic has letters Persian / Urdu do not use, Persian is what remains.
 */
public final class ArabicScriptDetector {

    private ArabicScriptDetector() { }

    private static boolean isArabicScript(int c) {
        return (c >= 0x0600 && c <= 0x06FF) || (c >= 0x0750 && c <= 0x077F) || (c >= 0xFB50 && c <= 0xFDFF) || (c >= 0xFE70 && c <= 0xFEFF);
    }

    public record Result(String language, int arabic, int persian, int urdu, int letters) { }

    private static final String URDU_ONLY = "\u0679\u0688\u0691\u06BA\u06D2\u06C1\u06BE\u06D3";          // retroflex T D R, noon ghunna, bari yeh, heh goal, heh doachashmee
    private static final String ARABIC_ONLY = "\u0643\u064A\u0649\u0629\u0623\u0625\u0640";               // kaf, yeh, alef maksura, teh marbuta, hamza-alefs, tatweel
    private static final String PERSIAN_URDU = "\u06A9\u06CC\u067E\u0686\u0698\u06AF";                   // keheh, farsi yeh, peh, tcheh, jeh, gaf
    private static final String[] ARABIC_WORDS = {"\u0641\u064A", "\u0645\u0646", "\u0639\u0644\u0649", "\u0625\u0644\u0649", "\u0647\u0630\u0627", "\u0627\u0644\u062A\u064A", "\u0627\u0644\u0630\u064A", "\u0647\u0630\u0647"};
    private static final String[] PERSIAN_WORDS = {"\u06A9\u0647", "\u0627\u06CC\u0646", "\u0627\u0633\u062A", "\u0628\u0631\u0627\u06CC", "\u0631\u0627", "\u0627\u0632", "\u0628\u0627", "\u0648"};

    public static Result detect(String text) {
        int letters = 0, ur = 0, ar = 0, fa = 0;
        if (text != null) {
            for (int i = 0; i < text.length(); i++) {
                char c = text.charAt(i);
                if (isArabicScript(c) && Character.isLetter(c)) {
                    letters++;
                }
                if (URDU_ONLY.indexOf(c) >= 0) {
                    ur += 3;
                } else if (ARABIC_ONLY.indexOf(c) >= 0) {
                    ar += 2;
                } else if (PERSIAN_URDU.indexOf(c) >= 0) {
                    fa += 1;
                }
            }
            for (String token : text.split("[\\s\\p{Punct}\u060C\u061B\u061F\u06D4]+")) {
                for (String w : ARABIC_WORDS) {
                    if (token.equals(w)) {
                        ar += 3;
                    }
                }
                for (String w : PERSIAN_WORDS) {
                    if (token.equals(w)) {
                        fa += 3;
                    }
                }
                if (token.length() > 3 && token.startsWith("\u0627\u0644")) {
                    ar += 1;                                                 // the Arabic article al-
                }
            }
        }
        String lang;
        if (letters < 10) {
            lang = "unknown";
        } else if (ur > 0 && ur * 2 >= ar && ur >= fa / 2) {
            lang = "ur";
        } else if (ar >= 3 && ar > fa * 0.7 && ar > ur) {
            lang = "ar";
        } else if (fa >= 3 && fa >= ar && ur == 0) {
            lang = "fa";
        } else {
            lang = "unknown";
        }
        return new Result(lang, ar, fa, ur, letters);
    }
}
