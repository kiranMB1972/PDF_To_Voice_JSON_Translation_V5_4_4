package com.org.pdfplatform.pdf;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Keeps only what a person would READ aloud from the text a PDF yields.
 * A school workbook (text + pictures + answer lines) typically gives: dotted/underscore answer lines (nearly half of all
 * characters), a watermark on every page, the same running header and footer on every page, page numbers, scan prompts
 * and stray single letters. None of that should be spoken or translated.
 *
 * Rules (pure functions, no PDF library needed, fully unit tested):
 *  1. A line made only of fill-in characters (. ... ___ ---) is an answer line: dropped.
 *  2. Inside a sentence a long run of them is a blank to fill in: spoken as "blank" (Latin text) or as a pause (other scripts).
 *     A run at the end of a line is just the answer space: dropped. Short "..." / "..." (3-4 characters) is a real ellipsis: kept.
 *  3. Furniture: a line (digits ignored) that repeats on at least a quarter of the pages is a header/footer/watermark: dropped.
 *     Known watermark words (NOT TO BE REPUBLISHED, @KTBS) are removed even on a single page.
 *  4. A lone page number (1-3 digits or a roman numeral) at the top or bottom of a page is dropped; so are stray single letters.
 *  5. Lines of one paragraph that the PDF broke in the middle of a sentence are joined; "a)" / "1." labels stay with their text.
 *  6. A page with fewer than 4 words / 20 letters left has NO readable text: it is returned as an empty string.
 */
public final class ReadableText {

    /** 5 or more fill-in characters in a row (spaces between them allowed), e.g. ".........." or "_ _ _ _ _" or "-----". */
    private static final Pattern BLANK_RUN = Pattern.compile("(?:[.\\u2026\\u00B7\\u2022_\\-\\u2013\\u2014=~*\\u2500-\\u257F\\u25A1\\u2610]\\s?){5,}");
    private static final Pattern WATERMARK = Pattern.compile("NOT\\s+TO\\s+BE\\s+REPUBLISHED|@\\s?KTBS", Pattern.CASE_INSENSITIVE);
    private static final Pattern PAGE_NUMBER = Pattern.compile("^(?:\\p{Nd}{1,3}|[ivxlcdm]{1,6})$", Pattern.CASE_INSENSITIVE);
    private static final Pattern LABEL_ONLY = Pattern.compile("^(?:\\(?[A-Za-z0-9]{1,3}[.)]|\\([A-Za-z0-9]{1,3}\\))$");
    private static final double FURNITURE_SHARE = 0.25;
    private static final int MIN_FURNITURE_PAGES = 3;

    private ReadableText() { }

    /** @return one cleaned string per input page ("" when the page has nothing worth reading) */
    public static List<String> clean(List<String> rawPages) {
        int n = rawPages.size();
        List<List<String>> lines = new ArrayList<>(n);
        for (String raw : rawPages) {
            lines.add(splitLines(raw));
        }
        Set<String> furniture = furnitureKeys(lines);

        List<String> out = new ArrayList<>(n);
        for (List<String> pageLines : lines) {
            out.add(cleanPage(pageLines, furniture));
        }
        return out;
    }

    /** True when the cleaned text is enough to read aloud (not just a header, number or answer lines). */
    public static boolean isReadable(String cleaned) {
        if (cleaned == null || cleaned.isBlank()) {
            return false;
        }
        int letters = 0;
        for (int i = 0; i < cleaned.length(); i++) {
            if (Character.isLetter(cleaned.charAt(i))) {
                letters++;
            }
        }
        return letters >= 20 && cleaned.trim().split("\\s+").length >= 4;
    }

    // ---------------------------------------------------------------------------------------------------- internals

    private static List<String> splitLines(String raw) {
        List<String> out = new ArrayList<>();
        if (raw == null) {
            return out;
        }
        for (String l : raw.replace('\u00A0', ' ').replaceAll("[\\u200B\\u200C\\u200D\\uFEFF]", "").split("\\r?\\n|\\f")) {
            String t = l.replaceAll("[ \\t]+", " ").strip();
            if (!t.isEmpty()) {
                out.add(t);
            }
        }
        return out;
    }

    private static String furnitureKey(String line) {
        return line.toLowerCase(Locale.ROOT).replaceAll("\\p{Nd}+", "#");
    }

    private static int letters(String s) {
        int c = 0;
        for (int i = 0; i < s.length(); i++) {
            if (Character.isLetter(s.charAt(i))) {
                c++;
            }
        }
        return c;
    }

    /** Lines that repeat on a quarter of the pages (headers, footers, "Scan for additional learning" ...). */
    private static Set<String> furnitureKeys(List<List<String>> pages) {
        Set<String> result = new HashSet<>();
        int n = pages.size();
        if (n < MIN_FURNITURE_PAGES + 1) {
            return result;
        }
        Map<String, Integer> pagesWith = new HashMap<>();
        for (List<String> page : pages) {
            Set<String> seen = new HashSet<>();
            for (String l : page) {
                if (letters(l) >= 3 && l.length() <= 140 && !BLANK_RUN.matcher(l).find()) {
                    seen.add(furnitureKey(l));
                }
            }
            for (String k : seen) {
                pagesWith.merge(k, 1, Integer::sum);
            }
        }
        int threshold = Math.max(MIN_FURNITURE_PAGES, (int) Math.ceil(FURNITURE_SHARE * n));
        for (Map.Entry<String, Integer> e : pagesWith.entrySet()) {
            if (e.getValue() >= threshold) {
                result.add(e.getKey());
            }
        }
        return result;
    }

    private static boolean mostlyLatin(List<String> lines) {
        int latin = 0;
        int other = 0;
        for (String l : lines) {
            for (int i = 0; i < l.length(); i++) {
                char c = l.charAt(i);
                if (Character.isLetter(c)) {
                    if (c < 0x250) {
                        latin++;
                    } else {
                        other++;
                    }
                }
            }
        }
        return latin >= other;
    }

    private static String cleanPage(List<String> pageLines, Set<String> furniture) {
        boolean latin = mostlyLatin(pageLines);
        String placeholder = latin ? " blank " : " \u2026 ";
        List<String> kept = new ArrayList<>();
        int total = pageLines.size();
        for (int idx = 0; idx < total; idx++) {
            String line = pageLines.get(idx);
            if (furniture.contains(furnitureKey(line)) && letters(line) >= 3 && !BLANK_RUN.matcher(line).find()) {
                continue;                                             // running header / footer / repeated prompt
            }
            line = WATERMARK.matcher(line).replaceAll(" ").strip();
            if (line.isEmpty()) {
                continue;
            }
            boolean edge = idx < 2 || idx >= total - 2;
            if (edge && PAGE_NUMBER.matcher(line).matches()) {
                continue;                                             // lone page number at the top / bottom
            }
            line = blanks(line, placeholder);
            if (line.isEmpty() || (letters(line) == 0 && !hasDigit(line))) {
                continue;                                             // only symbols or an answer line
            }
            if (line.length() == 1 && Character.isLetter(line.charAt(0))) {
                continue;                                             // stray single letter
            }
            kept.add(line);
        }
        String text = join(kept);
        return isReadable(text) ? text : "";
    }

    private static boolean hasDigit(String s) {
        for (int i = 0; i < s.length(); i++) {
            if (Character.isDigit(s.charAt(i))) {
                return true;
            }
        }
        return false;
    }

    /** Blank runs: trailing / leading ones vanish, inner ones become the spoken placeholder. */
    private static String blanks(String line, String placeholder) {
        Matcher m = BLANK_RUN.matcher(line);
        if (!m.find()) {
            return line;
        }
        String s = line.strip();
        s = BLANK_RUN.matcher(s).replaceAll("\u0000");
        s = s.replaceAll("^[\\u0000\\s]+", "").replaceAll("[\\u0000\\s]+$", "");        // ends: just answer space
        s = s.replace("\u0000", placeholder).replaceAll("\\s+", " ").strip();
        return s;
    }

    /** Joins lines of the same paragraph; keeps "a)" / "1." labels with their text; mends words the PDF hyphenated at a line end. */
    private static String join(List<String> lines) {
        List<String> paragraphs = new ArrayList<>();
        for (String l : lines) {
            if (paragraphs.isEmpty()) {
                paragraphs.add(l);
                continue;
            }
            int last = paragraphs.size() - 1;
            String prev = paragraphs.get(last);
            if (LABEL_ONLY.matcher(prev).matches()) {
                paragraphs.set(last, prev + " " + l);
            } else if (prev.endsWith("-") && prev.length() > 1 && Character.isLetter(prev.charAt(prev.length() - 2))
                    && Character.isLowerCase(l.charAt(0))) {
                paragraphs.set(last, prev.substring(0, prev.length() - 1) + l);          // "educa-" + "tion" -> "education"
            } else if (continuesSentence(prev, l)) {
                paragraphs.set(last, prev + " " + l);
            } else {
                paragraphs.add(l);
            }
        }
        return String.join("\n", paragraphs).strip();
    }

    private static boolean continuesSentence(String prev, String next) {
        char last = prev.charAt(prev.length() - 1);
        if (".?!:;\u0964\u0965\u061F\u06D4\"\u201D)".indexOf(last) >= 0) {          // danda, double danda (end of a Sanskrit verse), Arabic ? and Urdu full stop
            return false;
        }
        if (LABEL_ONLY.matcher(next).matches() || next.isEmpty()) {
            return false;
        }
        char first = next.charAt(0);
        return Character.isLowerCase(first) || last == ',' || (Character.isLetter(first) && !Character.isUpperCase(first));
    }
}
