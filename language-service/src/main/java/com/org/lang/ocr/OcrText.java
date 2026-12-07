package com.org.lang.ocr;

import java.util.regex.Pattern;
import java.util.stream.Collectors;

/** V4.4.4.4.4 - cleaner for text read from a PICTURE (twin of the main app TextOnly): only reading text stays (grids, borders, symbols, emoji, dot leaders, watermark pieces go). */
public final class OcrText {

    private static final Pattern JUNK = Pattern.compile("[\\u2190-\\u23FF\\u2400-\\u24FF\\u2500-\\u27BF\\u2900-\\u2BFF\\uE000-\\uF8FF\\uFFF0-\\uFFFF\\u00A4-\\u00A9\\u00AC\\u00AE\\u00B1\\u00B6\\u00D7\\u00F7\\u2020-\\u2027\\u2030-\\u205E]"
            + "|[\\uD83C-\\uD83E][\\uDC00-\\uDFFF]|[\\u0000-\\u0008\\u000B\\u000C\\u000E-\\u001F\\u007F-\\u009F\\u200B\\u200E\\u200F\\u2028\\u2029\\uFEFF\\uFFFD]");
    private static final Pattern RUNS = Pattern.compile("([\\-_=*~#|\\\\/+<>^.\\u00B7\\u2022]\\s*){3,}");
    private static final Pattern HAS_WORD = Pattern.compile("[A-Za-z0-9\\u00C0-\\u024F\\u0370-\\u1FFF\\u2C00-\\uD7FF]");
    private static final Pattern SHORT_LATIN = Pattern.compile("^[A-Za-z0-9@ ]{1,4}$");

    private OcrText() { }

    public static String clean(String text) {
        if (text == null) {
            return "";
        }
        String s = RUNS.matcher(JUNK.matcher(text).replaceAll(" ")).replaceAll(" ");
        return s.lines()
                .map(l -> l.replaceAll("[ \\t]{2,}", " ").replaceAll("^[ \\t\\-_|:;,.]+|[ \\t|]+$", ""))
                .filter(l -> !l.isEmpty() && HAS_WORD.matcher(l).find() && !SHORT_LATIN.matcher(l).matches() && !tinyTokens(l))
                .collect(Collectors.joining("\n"));
    }

    private static boolean tinyTokens(String l) {
        String[] t = l.split("\\s+");
        if (t.length < 2 || l.length() > 7) {
            return false;
        }
        for (String x : t) {
            if (x.length() > 2) {
                return false;
            }
        }
        return true;
    }
}
