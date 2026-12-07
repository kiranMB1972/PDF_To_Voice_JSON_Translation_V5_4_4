package com.org.pdfplatform.legacy;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * V5.3.3.1 - Nudi / Baraha (ANSI) to Unicode Kannada. The Karnataka text books (KTBS, every class, every subject typed in Kannada script - Kannada, Tulu, Konkani,
 * Arebhashe, Sanskrit in Kannada letters) are typeset with the government font Nudi 01e / 01k (and its twin Baraha "BRH"). The PDF's text layer then holds keyboard
 * characters such as "PÀ£ÁðlPÀ ¸ÀPÁðgÀ" instead of "ಕರ್ನಾಟಕ ಸರ್ಕಾರ". Before this version such a page was GARBLED_FONT (junk) and could only be read by picture (OCR):
 * slow, and the OCR language data had to be on the PC. This converter turns it into real Unicode Kannada in microseconds, so Analyze reads EVERY page as text.
 * <p>
 * How it works (pure functions, no state, safe on any thread):
 * 1) the word is cut into Nudi glyphs, longest glyph first ("ªÀÄ" = ma, "AiÀÄ" = ya, "¨s" = bha, "Q" = ki ...);
 * 2) the glyphs are put together into syllables: consonant + the conjunct signs typed after it (the "ottu", e.g. "Û" = the small ta below) + the vowel signs,
 *    the arkavattu "ð" (reph, typed AFTER its syllable) is moved in front as "ರ್", two-part vowels are joined (e + uu = o, e + length = ee, i + length = ii ...);
 * 3) the syllable is written in Unicode order: (ರ್) + consonant + (್ + conjunct)... + vowel sign + anusvara / visarga.
 * Measured on the four Class 9 Kannada books (2026-27): 40 pages, 6,000+ words compared with Tesseract OCR of the same page: every difference left is an OCR slip,
 * a word split by the page layout or the English watermark (the reader only converts text that is set in a Nudi / Baraha font, so English is never touched).
 */
public final class NudiConverter {

    private static final char HALANT = '್';
    private static final String V_AA = "ಾ", V_I = "ಿ", V_II = "ೀ", V_U = "ು", V_UU = "ೂ", V_R = "ೃ",
            V_E = "ೆ", V_EE = "ೇ", V_AI = "ೈ", V_O = "ೊ", V_OO = "ೋ", V_AU = "ೌ";
    /** placeholders for the two "length" glyphs, resolved when the syllable is complete */
    private static final String LEN = "\u0001", AI_LEN = "\u0002";

    private enum Kind { CONS, VOWEL, SIGN, OTTU, REPH, TAIL }

    private record Glyph(Kind kind, String value, String sign) { }

    private static final Map<String, Glyph> TABLE = new HashMap<>();
    private static final int MAX_GLYPH;
    private static final Pattern WORD = Pattern.compile("\\S+");

    private static void cons(String glyph, String consonant, String sign) { TABLE.put(glyph, new Glyph(Kind.CONS, consonant, sign)); }

    static {
        String[][] vowels = {{"C", "ಅ"}, {"D", "ಆ"}, {"E", "ಇ"}, {"F", "ಈ"}, {"G", "ಉ"}, {"H", "ಊ"}, {"IÄ", "ಋ"}, {"J", "ಎ"}, {"K", "ಏ"}, {"L", "ಐ"},
                {"M", "ಒ"}, {"N", "ಓ"}, {"O", "ಔ"}};
        for (String[] v : vowels) {
            TABLE.put(v[0], new Glyph(Kind.VOWEL, v[1], ""));
        }
        // base glyph, glyph with the vowel sign i (null = none), consonant
        String[][] consonants = {
            {"P", "Q", "ಕ"}, {"S", "T", "ಖ"}, {"R", null, "ಖ"}, {"U", "V", "ಗ"}, {"W", "X", "ಘ"}, {"Y", null, "ಙ"},
            {"Z", "a", "ಚ"}, {"b", "c", "ಛ"}, {"e", "f", "ಜ"}, {"d", null, "ಜ"}, {"k", null, "ಞ"},
            {"m", "n", "ಟ"}, {"l", null, "ಟ"}, {"o", "p", "ಠ"}, {"q", "r", "ಡ"}, {"qs", "rü", "ಢ"}, {"t", null, "ಣ"}, {"u", null, "ಣ"},
            {"v", "w", "ತ"}, {"x", "y", "ಥ"}, {"z", "¢", "ದ"}, {"zs", "¢ü", "ಧ"}, {"£", "¤", "ನ"},
            {"¥", "¦", "ಪ"}, {"¥s", "¦ü", "ಫ"}, {"¨", "©", "ಬ"}, {"§", null, "ಬ"}, {"¨s", "©ü", "ಭ"},
            {"g", "j", "ರ"}, {"®", "°", "ಲ"}, {"¯", null, "ಲ"}, {"ª", "«", "ವ"}, {"±", "²", "ಶ"}, {"µ", "¶", "ಷ"}, {"μ", null, "ಷ"},
            {"¸", "¹", "ಸ"}, {"º", "»", "ಹ"}, {"¼", "½", "ಳ"}, {"¾", null, "ಱ"}, {"¿", null, "ೞ"}};
        for (String[] c : consonants) {
            cons(c[0], c[2], "");
            if (c[1] != null) {
                cons(c[1], c[2], V_I);
            }
        }
        // ma, ya and jha are built of several glyphs
        cons("ªÀÄ", "ಮ", ""); cons("ªÀi", "ಮ", ""); cons("ªÉÄ", "ಮ", V_E); cons("ªÉÆ", "ಮ", V_O); cons("«Ä", "ಮ", V_I);
        cons("AiÀÄ", "ಯ", ""); cons("AiÀi", "ಯ", ""); cons("AiÉÄ", "ಯ", V_E); cons("AiÉÆ", "ಯ", V_O); cons("¬Ä", "ಯ", V_I);
        cons("gÀhÄ", "ಝ", ""); cons("gÀhi", "ಝ", ""); cons("gÉhÄ", "ಝ", V_E); cons("jhÄ", "ಝ", V_I);
        cons("tÂ", "ಣ", V_I);
        String[][] signs = {{"À", ""}, {"õ", ""}, {"Á", V_AA}, {"Â", V_I}, {"Ä", V_U}, {"Å", V_U}, {"Æ", V_UU}, {"Ç", V_UU}, {"È", V_R}, {"ø", V_R},
                {"É", V_E}, {"Ê", AI_LEN}, {"Ë", V_AU}, {"Ã", LEN}, {"ï", String.valueOf(HALANT)}, {"ö", ""}, {"÷", ""}};
        for (String[] s : signs) {
            TABLE.put(s[0], new Glyph(Kind.SIGN, s[1], ""));
        }
        String[][] ottu = {{"Ì", "ಕ"}, {"Í", "ಖ"}, {"Î", "ಗ"}, {"Ï", "ಘ"}, {"Ñ", "ಚ"}, {"Ò", "ಛ"}, {"Ó", "ಜ"}, {"Ô", "ಝ"}, {"Õ", "ಞ"}, {"Ö", "ಟ"},
                {"×", "ಠ"}, {"Ø", "ಡ"}, {"Ù", "ಢ"}, {"Ú", "ಣ"}, {"Û", "ತ"}, {"Ü", "ಥ"}, {"Ý", "ದ"}, {"Þ", "ಧ"}, {"ß", "ನ"}, {"à", "ಪ"}, {"á", "ಫ"},
                {"â", "ಬ"}, {"ã", "ಭ"}, {"ä", "ಮ"}, {"å", "ಯ"}, {"æ", "ರ"}, {"ç", "ರ"}, {"è", "ಲ"}, {"é", "ವ"}, {"ê", "ಶ"}, {"ë", "ಷ"}, {"ì", "ಸ"},
                {"í", "ಹ"}, {"î", "ಳ"}};
        for (String[] o : ottu) {
            TABLE.put(o[0], new Glyph(Kind.OTTU, o[1], ""));
        }
        TABLE.put("ð", new Glyph(Kind.REPH, "", ""));
        TABLE.put("A", new Glyph(Kind.TAIL, "ಂ", ""));
        TABLE.put("B", new Glyph(Kind.TAIL, "ಃ", ""));
        MAX_GLYPH = TABLE.keySet().stream().mapToInt(String::length).max().orElse(1);
    }

    private NudiConverter() { }

    /** The Nudi / Baraha text of a page, line or word as Unicode Kannada. White space, digits and punctuation stay where they are. */
    public static String convert(String nudi) {
        if (nudi == null || nudi.isEmpty()) {
            return nudi == null ? "" : nudi;
        }
        nudi = joinSpaced(nudi);
        Matcher m = WORD.matcher(nudi);
        StringBuilder out = new StringBuilder(nudi.length() + 16);
        int last = 0;
        while (m.find()) {
            out.append(nudi, last, m.start()).append(convertWord(m.group()));
            last = m.end();
        }
        return out.append(nudi, last, nudi.length()).toString();
    }

    /** Glyphs that can never start a syllable (vowel signs, conjunct signs, arkavattu, halant): a space in front of one is the PDF spacing a justified line. */
    private static final Pattern SPACED = Pattern.compile("[ \\t\\u00A0]+(?=[\\u00C0-\\u00CB\\u00CC-\\u00F0\\u00F5-\\u00F8\\u00FC])");

    /** "PÉ ÆAqÀÄ" -> "PÉÆAqÀÄ": letters of one word that a justified line spread apart are put together again (only in front of a dependent glyph). */
    static String joinSpaced(String nudi) {
        return SPACED.matcher(nudi).replaceAll("");
    }

    /** True when the text (a page) holds Nudi glyphs in quantity: the typical "À" talekattu glyph and its partners. Used when the font name is not known. */
    public static boolean looksNudi(String text) {
        if (text == null || text.length() < 20) {
            return false;
        }
        int letters = 0, talekattu = 0, nudi = 0;
        for (int i = 0; i < text.length(); i++) {
            char c = text.charAt(i);
            if (Character.isWhitespace(c)) {
                continue;
            }
            letters++;
            if (c == 'À') {
                talekattu++;
            }
            if (c >= 0xA0 && c <= 0xFF) {
                nudi++;
            }
        }
        return letters >= 20 && talekattu * 12 >= letters && nudi * 3 >= letters;
    }

    /** True when the whole page is believable Nudi text and the conversion gives mostly Kannada letters (the same safety rule as Shree-Dev). */
    public static boolean convertible(String page) {
        if (!looksNudi(page)) {
            return false;
        }
        String out = convert(page);
        long letters = out.codePoints().filter(Character::isLetter).count();
        long kan = out.codePoints().filter(c -> c >= 0x0C80 && c <= 0x0CFF && Character.isLetter(c)).count();
        return letters >= 20 && kan >= 0.75 * letters;
    }

    /**
     * Pages of a reader whose font name did not say "Nudi" (a renamed or embedded-without-name font): every page that is believably Nudi becomes Unicode Kannada,
     * the others are untouched (same order, same size). Here the font of each word is not known, so words made only of capital letters / '@' (an English
     * watermark such as "@KTBS", "NOT TO BE REPUBLISHED") and web / mail addresses are left as they are.
     */
    public static List<String> repairPages(List<String> rawPages) {
        List<String> out = new ArrayList<>(rawPages.size());
        rawPages.stream().map(p -> convertible(p) ? convertGuessing(p) : p).forEachOrdered(out::add);
        return out;
    }

    private static final Pattern ENGLISH_CAPS = Pattern.compile("[@(]?[A-Z]{2,}[)\\].,:;!?]*|@.*|https?:.*|www\\..*|.*@.*\\..*");

    /** Like {@link #convert} but English capitals, addresses and the like stay English (used only when the font name is unknown). */
    public static String convertGuessing(String nudi) {
        if (nudi == null || nudi.isEmpty()) {
            return nudi == null ? "" : nudi;
        }
        nudi = joinSpaced(nudi);
        Matcher m = WORD.matcher(nudi);
        StringBuilder out = new StringBuilder(nudi.length() + 16);
        int last = 0;
        while (m.find()) {
            String w = m.group();
            out.append(nudi, last, m.start()).append(ENGLISH_CAPS.matcher(w).matches() ? w : convertWord(w));
            last = m.end();
        }
        return out.append(nudi, last, nudi.length()).toString();
    }

    private static final class Syllable {
        String consonant;
        final StringBuilder signs = new StringBuilder();
        final StringBuilder ottu = new StringBuilder();
        boolean reph;
        final StringBuilder tail = new StringBuilder();

        Syllable(String consonant, String sign) {
            this.consonant = consonant;
            signs.append(sign);
        }

        String write() {
            String vs = vowel(signs.toString());
            String halant = "";
            int h = vs.indexOf(HALANT);
            if (h >= 0) {
                vs = vs.replace(String.valueOf(HALANT), "");
                halant = String.valueOf(HALANT);
            }
            return (reph ? "ರ" + HALANT : "") + consonant + ottu + vs + halant + tail;
        }
    }

    /** Joins the two-part vowels and resolves the length glyphs. */
    static String vowel(String s) {
        if (s.isEmpty()) {
            return s;
        }
        String v = s.replace(V_E + V_UU + LEN, V_OO).replace(V_E + V_U + LEN, V_OO).replace(V_E + V_UU, V_O).replace(V_E + V_U, V_O)
                .replace(V_O + LEN, V_OO).replace(V_E + LEN, V_EE).replace(V_E + AI_LEN, V_AI).replace(V_I + LEN, V_II).replace(V_AA + LEN, V_AA);
        return v.replace(LEN, "").replace(AI_LEN, V_AI);
    }

    static String convertWord(String w) {
        StringBuilder out = new StringBuilder(w.length() + 8);
        Syllable syl = null;
        int i = 0;
        while (i < w.length()) {
            Glyph g = null;
            int len = Math.min(MAX_GLYPH, w.length() - i);
            for (; len > 0; len--) {
                g = TABLE.get(w.substring(i, i + len));
                if (g != null) {
                    break;
                }
            }
            if (g == null) {
                if (syl != null) {
                    out.append(syl.write());
                    syl = null;
                }
                out.append(w.charAt(i));
                i++;
                continue;
            }
            i += len;
            switch (g.kind()) {
                case CONS, VOWEL -> {
                    if (syl != null) {
                        out.append(syl.write());
                    }
                    syl = new Syllable(g.value(), g.sign());
                }
                case SIGN -> {
                    if (syl != null) {
                        syl.signs.append(g.value());
                    }
                }
                case OTTU -> {
                    if (syl != null) {
                        syl.ottu.append(HALANT).append(g.value());
                    }
                }
                case REPH -> {
                    if (syl != null) {
                        syl.reph = true;
                    }
                }
                case TAIL -> {
                    if (syl != null) {
                        syl.tail.append(g.value());
                    } else {
                        out.append(g.value());
                    }
                }
            }
        }
        if (syl != null) {
            out.append(syl.write());
        }
        return out.toString();
    }
}
