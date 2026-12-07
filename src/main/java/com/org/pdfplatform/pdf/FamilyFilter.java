package com.org.pdfplatform.pdf;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * V4.4.4.4.2 - the family-friendly page filter of the School / Elders / Youth editions (same rules as static/js/audience.js).
 * ONE strong word (or any word of config/blocked-words.txt, any language) blocks a page; WEAK words block it only when two or more DIFFERENT ones are on the page,
 * so a biology page about "sexual reproduction" or a recipe with "breast" is not blocked. Runs on the server in the edition's runnable JAR - the browser cannot switch it off.
 */
public class FamilyFilter {

    private static final List<String> STRONG = List.of("porn", "porno", "pornography", "erotic", "erotica", "orgasm", "nude", "nudes", "naked",
            "striptease", "fetish", "horny", "seduce", "seduction", "molest", "rapist", "xxx");
    private static final List<String> WEAK = List.of("sex", "sexual", "sexy", "breast", "breasts", "nipple", "nipples", "genital", "genitals", "lust", "lustful",
            "kinky", "sensual", "aroused", "moan", "moaning", "naughty", "intercourse", "rape", "kiss", "bedroom", "undress", "lingerie");

    private final List<String> extra = new ArrayList<>();

    public FamilyFilter(List<String> extraWords) {
        if (extraWords != null) {
            for (String w : extraWords) {
                String x = w == null ? "" : w.strip().toLowerCase(Locale.ROOT);
                if (!x.isEmpty() && !x.startsWith("#") && !extra.contains(x)) {
                    extra.add(x);
                }
            }
        }
    }

    /** Reads one word per line (# = comment) from the file; a missing file is fine. */
    public static FamilyFilter fromFile(Path file) {
        try {
            if (file != null && Files.isRegularFile(file)) {
                return new FamilyFilter(Files.readAllLines(file, StandardCharsets.UTF_8));
            }
        } catch (IOException e) {
            // an unreadable word list must not stop the application: the built-in words still work
        }
        return new FamilyFilter(List.of());
    }

    private static boolean has(String text, String w) {
        boolean latin = w.chars().allMatch(c -> (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || c == ' ' || c == '\'' || c == '-');
        if (!latin) {
            return text.contains(w);
        }
        return Pattern.compile("(^|[^a-z])" + Pattern.quote(w) + "([^a-z]|$)").matcher(text).find();
    }

    /** true = the page is not family-friendly and must be skipped. */
    public boolean blocks(String pageText) {
        String t = pageText == null ? "" : pageText.toLowerCase(Locale.ROOT);
        for (String w : STRONG) {
            if (has(t, w)) {
                return true;
            }
        }
        for (String w : extra) {
            if (has(t, w)) {
                return true;
            }
        }
        int weak = 0;
        for (String w : WEAK) {
            if (has(t, w) && ++weak >= 2) {
                return true;
            }
        }
        return false;
    }
}
