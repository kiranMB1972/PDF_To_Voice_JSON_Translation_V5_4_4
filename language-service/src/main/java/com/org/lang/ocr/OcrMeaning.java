package com.org.lang.ocr;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * V5.3.3.3 - NEW. THE MEANING GATE for text read from a picture (OCR). Owner's rule: "intelligence is what this application must possess" - a line
 * that is not language is never shown, translated or spoken.
 *
 * Every OCR line is judged against the dictionary of the language chosen for the picture (Kannada, Hindi, Tamil ... - the dictionaries already inside
 * this service, offline) and the English dictionary:
 *  - a line keeps its place when at least a third of its words are real words, or when its Indian-script words are correctly built (a
 *    dictionary never holds every inflected form: "ಅರಿಯುವರು" is real Kannada and not in the list);
 *  - capitals out of a drawing ("RR", "KK", "EEE", "AA") are no proof of a word, even when the English list knows them as abbreviations;
 *  - Indian letters that cannot form a word ("ಪ್‌್ಪಪ್ಪಪಅ": a halant on a halant, a vowel sign with no letter) are no proof either;
 *  - such capitals at the edge of a good line are cut away ("EEE ಮರುಸಿಂಚನ ..." -> "ಮರುಸಿಂಚನ ...");
 *  - sums ("265 x 8 =") and short numbers stay; long rows of loose digits from dotted tracing lines ("3 35 353434 3%") go;
 *  - a lone letter on its own line stays only on a letter-chart page (three or more such lines: LKG "ಅ ಆ ಇ ಈ"), never as a stray mark on a busy page.
 * Pure Java, no Spring: the dictionary is handed in as a {@link Lookup}, so the rules are tested without the service.
 */
public final class OcrMeaning {

    /** Is this word in the dictionary of lang? null = there is no dictionary for lang. */
    public interface Lookup {
        Boolean known(String lang, String word);
    }

    /** What the gate did, for the response and the log. */
    public record Report(String text, int linesIn, int linesKept, List<String> dropped) { }

    private static final Pattern TOKEN = Pattern.compile("[\\p{L}\\p{M}\\p{N}\\u200C\\u200D]+(?:['\\u2019\\-][\\p{L}\\p{M}\\p{N}\\u200C\\u200D]+)*");
    private static final Pattern SUM = Pattern.compile("\\d\\s*[x\\u00D7*+\\-=/:\\u00F7]\\s*\\d|=\\s*$|=\\s*\\d|\\d\\s*%");
    private static final Pattern LIST = Pattern.compile("\\d+\\s*[,;]\\s*\\d+\\s*[,;]\\s*\\d+");
    private static final Pattern DIGIT_GROUP = Pattern.compile("[\\p{Nd}]+");

    private OcrMeaning() { }

    /** langs = the dictionaries of the picture's language(s), first the main one ("kn", "hi" ...); English is always consulted for Latin words. */
    public static Report filter(String text, List<String> langs, Lookup dict) {
        if (text == null || text.isBlank()) {
            return new Report(text == null ? "" : text, 0, 0, List.of());
        }
        String[] lines = text.split("\\R");
        java.util.Map<String, Integer> singles = new java.util.HashMap<>();
        for (String l : lines) {
            String k = l.strip().replaceAll("[\\p{P}\\p{S}\\s]", "");
            if (loneLetter(l.strip())) {
                singles.merge(k, 1, Integer::sum);
            }
        }
        boolean letterChart = singles.size() >= 3;
        java.util.Set<String> said = new java.util.HashSet<>();
        List<String> kept = new ArrayList<>(), dropped = new ArrayList<>();
        int in = 0;
        for (String raw : lines) {
            String l = raw.strip();
            if (l.isEmpty()) {
                continue;
            }
            in++;
            String verdict;
            if (loneLetter(l)) {
                /* a letter chart (three or more different letters) keeps each letter ONCE; a letter seen four times or more is a tracing row
                   ("ರೆ ರೆ ರೆ ..." to copy) and is not read at all */
                String k = l.replaceAll("[\\p{P}\\p{S}\\s]", "");
                verdict = letterChart && singles.getOrDefault(k, 0) < 4 && said.add(k) ? l : null;
            } else {
                verdict = judge(l, langs, dict, letterChart);
            }
            if (verdict == null) {
                dropped.add(l);
            } else {
                kept.add(verdict);
            }
        }
        return new Report(String.join("\n", kept), in, kept.size(), dropped);
    }

    /** The line as it should be read, or null when it is not language. */
    static String judge(String l, List<String> langs, Lookup dict, boolean letterChart) {
        if (loneLetter(l)) {
            return letterChart ? l : null;
        }
        List<String> tokens = new ArrayList<>();
        Matcher m = TOKEN.matcher(l);
        while (m.find()) {
            tokens.add(m.group());
        }
        int words = 0, good = 0, nativeGood = 0, nativeWords = 0;
        for (String t : tokens) {
            if (t.codePoints().anyMatch(Character::isDigit) || t.codePointCount(0, t.length()) < 2) {
                continue;
            }
            words++;
            if (isNative(t)) {
                nativeWords++;
                boolean built = wellBuilt(t);
                Boolean k = knownIn(t, langs, dict);
                if (Boolean.TRUE.equals(k)) {
                    good++;
                    nativeGood++;
                } else if (built && t.codePointCount(0, t.length()) >= 3) {
                    nativeGood++;                                                  // a correctly built word the list does not hold (inflected forms)
                }
            } else if (!weakLatin(t)) {
                Boolean k = knownLatin(t, langs, dict);
                if (k == null ? t.matches(".*[a-z]{3,}.*") : k) {
                    good++;
                }
            }
        }
        if (words == 0) {
            return numbersOnly(l) ? l : null;                                   // "23123 x 1000", "17", "5)" stay; "3 35 353434 3%" goes
        }
        int groups = 0;
        Matcher g = DIGIT_GROUP.matcher(l);
        while (g.find()) {
            groups++;
        }
        if (groups > 3 * words + 3 && !SUM.matcher(l).find() && !LIST.matcher(l).find()) {
            return null;                                                        // one word lost in a row of tracing dots: "ತರರಗರ] 8 0.8 8.0 8 8 ..."
        }
        boolean meaningful = good * 3 >= words && good > 0                      // a third of the words are real words
                || nativeWords > 0 && nativeGood * 2 >= nativeWords && nativeGood > 0;   // or half of the Indian-script words are real / well built
        if (!meaningful) {
            return null;
        }
        return nativeWords > 0 ? trimWeakEdges(l) : l;
    }

    private static Boolean knownIn(String t, List<String> langs, Lookup dict) {
        Boolean any = null;
        for (String lang : langs) {
            Boolean k = safe(dict, lang, t);
            if (Boolean.TRUE.equals(k)) {
                return true;
            }
            if (k != null) {
                any = false;
            }
        }
        return any;
    }

    private static Boolean knownLatin(String t, List<String> langs, Lookup dict) {
        Boolean en = safe(dict, "en", t);
        if (Boolean.TRUE.equals(en)) {
            return true;
        }
        for (String lang : langs) {                                            // Spanish / French pictures
            if ("es".equals(lang) || "fr".equals(lang)) {
                Boolean k = safe(dict, lang, t);
                if (Boolean.TRUE.equals(k)) {
                    return true;
                }
                if (k != null) {
                    en = false;
                }
            }
        }
        return en;
    }

    private static Boolean safe(Lookup dict, String lang, String t) {
        if (dict == null) {
            return null;
        }
        try {
            Boolean k = dict.known(lang, t);
            if (Boolean.FALSE.equals(k) && !t.equals(t.toLowerCase(Locale.ROOT))) {
                Boolean low = dict.known(lang, t.toLowerCase(Locale.ROOT));        // "Circle" at the start of a sentence
                return low == null ? k : low;
            }
            return k;
        } catch (RuntimeException e) {
            return null;
        }
    }

    /** Capitals of up to 3 letters ("RR", "KK", "EEE", "AA"), or any word made of one or two letters repeated ("KEKE", "EEEE"). */
    static boolean weakLatin(String t) {
        if (!t.chars().allMatch(c -> c < 0x250)) {
            return false;
        }
        String letters = t.replaceAll("[^A-Za-z]", "");
        if (letters.isEmpty()) {
            return true;
        }
        if (letters.length() <= 3 && letters.equals(letters.toUpperCase(Locale.ROOT))) {
            return true;
        }
        return letters.toLowerCase(Locale.ROOT).chars().distinct().count() <= 2 && letters.length() >= 3;
    }

    static boolean isNative(String t) {
        return t.codePoints().anyMatch(c -> Character.isLetter(c) && c >= 0x0600);
    }

    /** An Indian-script word built the way the script allows: it starts with a letter, no halant follows a halant, no more than three marks
     *  sit on one letter, and it has at least two letters. (Drawings read as letters break these rules: "ಪ್‌್ಪಪ್ಪಪಅ".) */
    static boolean wellBuilt(String t) {
        int bases = 0, marks = 0, prev = -1;
        for (int i = 0; i < t.length(); ) {
            int c = t.codePointAt(i);
            i += Character.charCount(c);
            int type = Character.getType(c);
            boolean mark = type == Character.NON_SPACING_MARK || type == Character.COMBINING_SPACING_MARK;
            if (c == 0x200C || c == 0x200D) {
                prev = c;
                continue;
            }
            if (mark) {
                if (bases == 0 || ++marks > 3) {
                    return false;
                }
                if (isHalant(c) && (isHalant(prev) || (prev == 0x200C || prev == 0x200D))) {
                    return false;
                }
            } else if (Character.isLetter(c)) {
                bases++;
                marks = 0;
            }
            prev = c;
        }
        return bases >= 2;
    }

    private static boolean isHalant(int c) {
        return c == 0x094D || c == 0x09CD || c == 0x0A4D || c == 0x0ACD || c == 0x0B4D || c == 0x0BCD || c == 0x0C4D || c == 0x0CCD || c == 0x0D4D;
    }

    /** One letter (with its marks) and at most one mark of punctuation: "ಈ", "ಆ.", "ಸ\"". */
    static boolean loneLetter(String l) {
        String s = l.replaceAll("[\\p{P}\\p{S}\\s]", "");
        if (s.isEmpty()) {
            return false;
        }
        int letters = 0;
        for (int i = 0; i < s.length(); ) {
            int c = s.codePointAt(i);
            i += Character.charCount(c);
            if (Character.isLetter(c)) {
                letters++;
            } else if (!(Character.getType(c) == Character.NON_SPACING_MARK || Character.getType(c) == Character.COMBINING_SPACING_MARK)) {
                return false;
            }
        }
        return letters == 1;
    }

    /** A line of numbers stays when it is a sum or short (a page number, an answer); a long row of loose digits is a dotted tracing line. */
    static boolean numbersOnly(String l) {
        if (SUM.matcher(l).find() || LIST.matcher(l).find()) {               // sums, and data lists "6, 13, 20, 12, 8" (statistics questions)
            return true;
        }
        int groups = 0;
        Matcher m = DIGIT_GROUP.matcher(l);
        while (m.find()) {
            groups++;
        }
        return groups > 0 && groups <= 3;
    }

    /** Cuts drawing capitals off the start and the end of a good Indian-language line. */
    static String trimWeakEdges(String l) {
        String[] parts = l.split("\\s+");
        int a = 0, b = parts.length - 1;
        while (a < b && edgeNoise(parts[a])) {
            a++;
        }
        while (b > a && edgeNoise(parts[b])) {
            b--;
        }
        if (a == 0 && b == parts.length - 1) {
            return l;
        }
        StringBuilder out = new StringBuilder();
        for (int i = a; i <= b; i++) {
            if (out.length() > 0) {
                out.append(' ');
            }
            out.append(parts[i]);
        }
        return out.toString();
    }

    private static boolean edgeNoise(String p) {
        String t = p.replaceAll("[\\p{P}\\p{S}]", "");
        return !t.isEmpty() && t.chars().allMatch(c -> c < 0x80 && Character.isLetter(c)) && weakLatin(t);
    }
}
