package com.org.pdfplatform.legacy;

import com.org.pdfplatform.pdf.LegacyAsciiFont;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/**
 * V5.3.1 - Shree-Dev (Shree Lipi 0706 / 0707 / 0709E) to Unicode Devanagari. The Class 9 Sanskrit books of the government site are typeset in this old font: the PDF's
 * text layer holds keyboard characters ("^d{V", "H$amo{V") and the old junk check marked the pages GARBLED_FONT, so Analyze and "Translate JSON &amp; speak" found nothing to read.
 * <p>
 * Steps (all pure functions - no state, safe on any thread): 1) every legacy character is replaced by the Devanagari it stands for (table), 2) the visual order of the old font is turned
 * into the logical Unicode order (the vowel sign i is typed BEFORE its consonant cluster, the reph is typed AFTER it), 3) the two-part vowels (a+aa = aa, e+aa = o ...) are joined,
 * 4) the colon after a Devanagari letter becomes the visarga. Plain English lines (page numbers, "Class IX") are left alone.
 */
public final class ShreeDevConverter {

    private static final Map<Character, String> MAP = new HashMap<>();
    static {
        for (int i = 0; i + 1 < ShreeDevTable.PAIRS.length; i += 2) {
            MAP.put(ShreeDevTable.PAIRS[i].charAt(0), ShreeDevTable.PAIRS[i + 1]);
        }
    }

    private static final java.util.Set<String> ENGLISH = java.util.Set.of("the", "and", "of", "is", "to", "in", "for", "on", "with", "class", "page", "standard", "std", "part",
            "book", "text", "chapter", "english", "school", "education", "department", "karnataka", "government", "by", "are", "this", "that");
    private static final char REPH = '';
    private static final char VIRAMA = '्';
    private static final char NUKTA = '़';
    private static final char I_SIGN = 'ि';
    private static final Pattern VISARGA = Pattern.compile("(?<=[\\u0900-\\u097F]):");
    private static final Pattern DEVANAGARI = Pattern.compile("[\\u0900-\\u097F]");

    private ShreeDevConverter() { }

    /** The legacy text of one page or line as Unicode Devanagari. Lines that are plain English stay as they are. */
    public static String convert(String legacy) {
        if (legacy == null || legacy.isEmpty()) {
            return "";
        }
        return legacy.lines().map(ShreeDevConverter::convertLine).collect(Collectors.joining("\n"));
    }

    /** True when the page is an old-font page AND the conversion is believable (most letters became Devanagari) - then the converted text can replace the junk. */
    public static boolean convertible(String legacyPage) {
        if (legacyPage == null || !LegacyAsciiFont.looksLegacy(legacyPage)) {
            return false;
        }
        String out = convert(legacyPage);
        long letters = out.codePoints().filter(Character::isLetter).count();
        long deva = out.codePoints().filter(c -> c >= 0x0900 && c <= 0x097F && Character.isLetter(c)).count();
        long latin = out.codePoints().filter(c -> c < 0x250 && Character.isLetter(c)).count();
        return letters >= 20 && deva >= 0.75 * letters && latin <= 0.12 * letters;
    }

    /** A page-list helper for the reader: every page that is believably Shree-Dev is replaced by its Unicode text, the others are returned untouched (same order, same size). */
    public static List<String> repairPages(List<String> rawPages) {
        return rawPages.stream().map(p -> convertible(p) ? convert(p) : p).collect(Collectors.toList());
    }

    static String convertLine(String line) {
        if (plainEnglish(line)) {
            return line;
        }
        StringBuilder v = new StringBuilder(line.length() + 8);
        String s = line.replace("Îm", "Î");
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            String m = MAP.get(c);
            v.append(m != null ? m : String.valueOf(c));
        }
        String out = logical(v.toString())
                .replace("अाे", "ओ").replace("अाै", "औ").replace("अा", "आ").replace("एे", "ऐ")
                .replace("ाे", "ो").replace("ाै", "ौ").replace(String.valueOf(REPH), "")
                .replace("‌", "").replace("‍", "");
        return VISARGA.matcher(out).replaceAll("ः");
    }

    /** A line without a single symbol of an old font and made of ordinary lower-case words (English page numbers, headings) is not converted. */
    static boolean plainEnglish(String line) {
        if (DEVANAGARI.matcher(line).find()) {
            return false;
        }
        for (int i = 0; i < line.length(); i++) {
            if ("$|{}^`~\\¡¢£¤¥§©«²´·»ÐÞþðÿ>".indexOf(line.charAt(i)) >= 0 || line.charAt(i) > 0x7E) {
                return false;
            }
        }
        for (String w : line.split("\\s+")) {
            for (int i = 1; i < w.length(); i++) {
                if (Character.isUpperCase(w.charAt(i)) && Character.isLowerCase(w.charAt(i - 1))) {
                    return false;            // a capital inside a word: aIH, OrdZ - old-font text
                }
            }
        }
        if (line.chars().filter(Character::isLetter).count() < 3 || LegacyAsciiFont.score(line) >= 0.05 || line.chars().noneMatch(Character::isLowerCase)) {
            return false;
        }
        for (String w : line.toLowerCase().split("[^a-z]+")) {      // a real English line has at least one everyday English word; one old-font word ("Xod:", "_hoe") has none
            if (ENGLISH.contains(w)) {
                return true;
            }
        }
        return false;
    }

    private static boolean cons(char c) {
        return (c >= 'क' && c <= 'ह') || (c >= 'क़' && c <= 'य़');
    }

    private static boolean matra(char c) {
        return c != I_SIGN && ((c >= 'ा' && c <= 'ौ') || (c >= 'ँ' && c <= 'ः') || c == 'ॢ' || c == 'ॣ');
    }

    /** Visual order of the old font -> logical Unicode order: [i-sign] cluster [signs] [reph]  =>  [ra+virama] cluster [i-sign] [signs]. */
    static String logical(String v) {
        StringBuilder out = new StringBuilder(v.length() + 4);
        int i = 0, n = v.length();
        while (i < n) {
            boolean pre = false;
            if (v.charAt(i) == I_SIGN && i + 1 < n && cons(v.charAt(i + 1))) {
                pre = true;
                i++;
            }
            if (i < n && cons(v.charAt(i))) {
                int j = i + 1;
                while (j + 1 < n && v.charAt(j) == VIRAMA && cons(v.charAt(j + 1))) {
                    j += 2;
                }
                if (j < n && v.charAt(j) == NUKTA) {
                    j++;
                }
                String cluster = v.substring(i, j);
                StringBuilder signs = new StringBuilder();
                while (j < n && (v.charAt(j) == VIRAMA || matra(v.charAt(j)))) {
                    signs.append(v.charAt(j++));
                }
                boolean reph = j < n && v.charAt(j) == REPH;
                if (reph) {
                    j++;
                }
                if (reph) {
                    out.append('र').append(VIRAMA);
                }
                out.append(cluster);
                if (pre) {
                    out.append(I_SIGN);
                }
                out.append(signs);
                i = j;
            } else {
                out.append(v.charAt(i++));
            }
        }
        return out.toString();
    }
}
