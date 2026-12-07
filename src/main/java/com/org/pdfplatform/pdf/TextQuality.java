package com.org.pdfplatform.pdf;

import java.util.ArrayList;
import java.util.List;

/**
 * Decides whether the text layer of a PDF page can be trusted, and removes junk lines from pages that mostly can.
 *
 * Why: old Kannada / Tamil / Telugu ... books were typeset with legacy fonts (Nudi, Baraha, ISM ...). Their text layer does not hold the real letters;
 * extraction gives a mix of wrong Indic letters, Latin-1 symbols (a-umlaut like characters, currency signs, paragraph marks), boxes and private-use glyphs.
 * Reading that aloud - or even showing it - is garbage, and because even the "Indic" letters in such text are wrong, the whole page is untrustworthy.
 * Such a page is reported as garbled (with the OCR language to use), a page with only a few bad lines just loses those lines.
 *
 * Pure Java, no dependencies.
 */
public final class TextQuality {

    /** @param text the text to use (junk lines removed; empty when garbled)  @param ocrLang Tesseract language code to read this page by picture, "" when unknown */
    public record Assessment(boolean garbled, String text, int removedLines, String ocrLang, double junkShare, String reason) { }

    private static final double LINE_JUNK_INDIC = 0.08;        // a line of an Indic/Arabic page with this much junk is dropped
    private static final double LINE_JUNK_LATIN = 0.30;        // a line of a Latin page (accents are normal there) needs much more
    private static final double PAGE_JUNK_SHARE = 0.08;
    private static final int MIN_VISIBLE = 8;

    private TextQuality() { }

    private enum Kind { SPACE, NEUTRAL, ASCII_LETTER, ACCENT, INDIC, ARABIC, JUNK, WEAK_JUNK, SYMBOL }

    private static Kind kind(int c) {
        if (Character.isWhitespace(c) || c == 0xA0 || (c >= 0x200B && c <= 0x200F) || c == 0xFEFF || c == 0x2060) {
            return Kind.SPACE;
        }
        if (c < 0x80) {
            return (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z') ? Kind.ASCII_LETTER : Kind.NEUTRAL;
        }
        if (c <= 0x9F) {
            return Kind.JUNK;
        }
        if (c <= 0xBF) {
            // punctuation that is normal everywhere: inverted marks, guillemets, middle dot, degree, plus-minus, copyright
            return switch (c) { case 0xA1, 0xBF, 0xAB, 0xBB, 0xB7, 0xB0, 0xB1, 0xA9, 0xAD -> Kind.NEUTRAL; default -> Kind.SYMBOL; };
        }
        if (c <= 0x24F) {
            return c == 0xD7 || c == 0xF7 ? Kind.NEUTRAL : Kind.ACCENT;      // accented Latin letters (and Latin Extended)
        }
        if (c >= 0x2B0 && c <= 0x2FF) {
            return Kind.JUNK;
        }
        if (c >= 0x400 && c <= 0x52F) {
            return Kind.SYMBOL;                                              // Cyrillic never occurs in these books; it appears in broken mappings
        }
        if ((c >= 0x600 && c <= 0x6FF) || (c >= 0x750 && c <= 0x77F) || (c >= 0xFB50 && c <= 0xFDFF) || (c >= 0xFE70 && c <= 0xFEFF)) {
            return Kind.ARABIC;
        }
        if (c >= 0x900 && c <= 0xDFF) {
            return Kind.INDIC;
        }
        if ((c >= 0x2500 && c <= 0x257F) || (c >= 0x25A0 && c <= 0x25FF) || c == 0x2610 || c == 0x2612) {
            return Kind.WEAK_JUNK;                                           // boxes: an answer blank in a worksheet, or a missing glyph
        }
        if (c >= 0x2300 && c <= 0x23FF) {
            return Kind.SYMBOL;
        }
        if ((c >= 0xE000 && c <= 0xF8FF) || c == 0xFFFD || (c >= 0xFFF0 && c <= 0xFFFF)) {
            return Kind.JUNK;
        }
        return Kind.NEUTRAL;
    }

    private static String scriptOcr(int c) {
        if (c >= 0x0C80 && c <= 0x0CFF) return "kan";
        if (c >= 0x0B80 && c <= 0x0BFF) return "tam";
        if (c >= 0x0C00 && c <= 0x0C7F) return "tel";
        if (c >= 0x0D00 && c <= 0x0D7F) return "mal";
        if (c >= 0x0900 && c <= 0x097F) return "hin+mar";
        if (c >= 0x0980 && c <= 0x09FF) return "ben";
        if (c >= 0x0A80 && c <= 0x0AFF) return "guj";
        if (c >= 0x0A00 && c <= 0x0A7F) return "pan";
        if (c >= 0x0B00 && c <= 0x0B7F) return "ori";
        return null;
    }

    private static final class Stats {
        int visible, indic, arabic, ascii, accent, junk, symbol;
        double weak;
        int[] script = new int[6];          // kan tam tel mal dev other-indic

        double junkScore(boolean accentsAllowed) {
            double j = junk + weak * 0.5;
            if (!accentsAllowed) {
                j += accent + symbol;
            } else {
                j += symbol * 0.5;
            }
            return j;
        }
    }

    private static Stats stats(String s) {
        Stats st = new Stats();
        int run = 0;                                                         // length of a run of fill-in characters: a worksheet blank, not junk
        int[] cps = s.codePoints().toArray();
        for (int i = 0; i < cps.length; i++) {
            int c = cps[i];
            Kind k = kind(c);
            if (k == Kind.SPACE) {
                continue;
            }
            st.visible++;
            switch (k) {
                case ASCII_LETTER -> st.ascii++;
                case ACCENT -> st.accent++;
                case ARABIC -> st.arabic++;
                case INDIC -> {
                    st.indic++;
                    String o = scriptOcr(c);
                    if (o != null) {
                        st.script[o.equals("kan") ? 0 : o.equals("tam") ? 1 : o.equals("tel") ? 2 : o.equals("mal") ? 3 : o.startsWith("hin") ? 4 : 5]++;
                    }
                }
                case JUNK -> st.junk++;
                case SYMBOL -> st.symbol++;
                case WEAK_JUNK -> {
                    int j = i, n = 0;
                    while (j < cps.length && (Character.isWhitespace(cps[j]) || kind(cps[j]) == Kind.WEAK_JUNK)) {
                        if (kind(cps[j]) == Kind.WEAK_JUNK) n++;
                        j++;
                    }
                    if (n >= 3) {                                            // ___ or a row of boxes = an answer blank
                        st.visible -= 1;
                        i = j - 1;
                        st.visible += n;
                    } else {
                        st.weak++;
                    }
                }
                default -> { }
            }
        }
        return st;
    }

    public static Assessment assess(String raw) {
        if (raw == null || raw.isBlank()) {
            return new Assessment(false, "", 0, "", 0, "");
        }
        Stats page = stats(raw);
        if (page.visible < MIN_VISIBLE) {
            return new Assessment(false, raw, 0, "", 0, "");
        }
        int scriptLetters = page.indic + page.arabic, latinLetters = page.ascii + page.accent;
        boolean accentsAllowed = scriptLetters < 0.03 * Math.max(1, scriptLetters + latinLetters);     // a Latin page (English, French, Spanish ...)
        String ocr = ocrHint(page, raw);

        double pageShare = page.junkScore(accentsAllowed) / page.visible;
        if (accentsAllowed) {
            // legacy fonts that extract as pure Latin-1 noise: far more accents and symbols than any real language has
            double noise = (page.accent + page.symbol + page.junk) / (double) Math.max(1, latinLetters + page.symbol + page.junk);
            if (noise >= 0.30 && page.visible >= 20) {
                return new Assessment(true, "", 0, ocr, noise, "Latin-1 noise typical of a legacy-font text layer");
            }
            // V4.4.4.4.2: old Hindi / Marathi / Kannada fonts that type keyboard characters ("aIH$a", "{h§Xr") - not English, never read or translated as English
            if (LegacyAsciiFont.looksLegacy(raw)) {
                return new Assessment(true, "", 0, ocr, LegacyAsciiFont.score(raw), "keyboard-character text of an old Indian font (Shree-Dev / Kruti Dev / Nudi type)");
            }
        } else if (pageShare >= PAGE_JUNK_SHARE) {
            return new Assessment(true, "", 0, ocr, pageShare, "Indic text mixed with Latin symbols, boxes or private-use glyphs (legacy font)");
        }

        String[] lines = raw.split("\\R", -1);
        List<String> keep = new ArrayList<>(lines.length);
        int nonEmpty = 0, junkLines = 0;
        for (String line : lines) {
            if (line.isBlank()) {
                keep.add(line);
                continue;
            }
            nonEmpty++;
            Stats ls = stats(line);
            double share = ls.visible == 0 ? 0 : ls.junkScore(accentsAllowed) / ls.visible;
            boolean bad = ls.visible >= 3 && share >= (accentsAllowed ? LINE_JUNK_LATIN : LINE_JUNK_INDIC);
            bad = bad || (accentsAllowed && LegacyAsciiFont.lineLooksLegacy(line));       // V4.4.4.4.2: a single old-font line on an English page is dropped too
            if (bad) {
                junkLines++;
            } else {
                keep.add(line);
            }
        }
        if (nonEmpty > 0 && (junkLines * 2 >= nonEmpty || (junkLines >= 3 && junkLines * 5 >= nonEmpty))) {
            return new Assessment(true, "", 0, ocr, (double) junkLines / nonEmpty, junkLines + " of " + nonEmpty + " lines are junk");
        }
        return new Assessment(false, junkLines == 0 ? raw : String.join("\n", keep).strip(), junkLines, ocr, pageShare, "");
    }

    private static String ocrHint(Stats s, String raw) {
        if (s.arabic > s.indic && s.arabic >= 5) {
            String l = com.org.pdfplatform.translate.ArabicScriptDetector.detect(raw).language();      // Arabic / Persian / Urdu pages need different Tesseract data
            return "ar".equals(l) ? "ara" : "fa".equals(l) ? "fas" : "urd";
        }
        int best = -1, idx = -1;
        for (int i = 0; i < s.script.length; i++) {
            if (s.script[i] > best) { best = s.script[i]; idx = i; }
        }
        if (best <= 0) {
            return "";
        }
        return switch (idx) { case 0 -> "kan"; case 1 -> "tam"; case 2 -> "tel"; case 3 -> "mal"; case 4 -> "hin+mar"; default -> ""; };
    }

    /** True when this single string is clean enough to show: used by the JSON / preview code as a last guard. */
    public static boolean isClean(String text) {
        Assessment a = assess(text);
        return !a.garbled() && a.removedLines() == 0;
    }
}
