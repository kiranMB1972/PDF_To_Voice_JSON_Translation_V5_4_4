package com.org.lang.ai;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Never trust a language model blindly. An AI proofreading answer is accepted only when it still looks like the SAME text in the SAME script:
 * not empty, about the same length, the same writing system, the same numbers, and no chatty preface. Otherwise the original text stays.
 */
public final class ProofreadGuard {

    public record Verdict(boolean accepted, String reason) { }

    private static final Pattern PREFACE = Pattern.compile("^\\s*(?:sure|here is|here's|certainly|of course|the corrected|corrected text|note:)", Pattern.CASE_INSENSITIVE);
    private static final Pattern NUMBER = Pattern.compile("\\p{N}+");

    private ProofreadGuard() { }

    private static int script(int c) {
        Character.UnicodeScript s = Character.UnicodeScript.of(c);
        return switch (s) {
            case KANNADA -> 1; case TAMIL -> 2; case TELUGU -> 3; case MALAYALAM -> 4; case DEVANAGARI -> 5; case ARABIC -> 6; case LATIN -> 7; default -> 0;
        };
    }

    private static int[] scripts(String t) {
        int[] n = new int[8];
        t.codePoints().filter(Character::isLetter).forEach(c -> n[script(c)]++);
        return n;
    }

    public static Verdict check(String original, String corrected) {
        if (corrected == null || corrected.isBlank()) return new Verdict(false, "The model returned nothing");
        if (PREFACE.matcher(corrected).find()) return new Verdict(false, "The model added an introduction instead of only the corrected text");
        double ratio = corrected.length() / (double) Math.max(1, original.length());
        if (ratio < 0.6 || ratio > 1.4) return new Verdict(false, "The corrected text has a very different length (" + Math.round(ratio * 100) + "%)");
        int[] a = scripts(original), b = scripts(corrected);
        int dom = 0;
        for (int i = 1; i < a.length; i++) if (a[i] > a[dom]) dom = i;
        int totalA = 0, totalB = 0;
        for (int i = 0; i < a.length; i++) { totalA += a[i]; totalB += b[i]; }
        if (totalA > 0 && totalB > 0 && a[dom] > 0.5 * totalA && b[dom] < 0.9 * totalB) return new Verdict(false, "The writing system changed (the text was translated or transliterated)");
        if (!numbers(original).equals(numbers(corrected))) return new Verdict(false, "The numbers in the text changed");
        return new Verdict(true, "");
    }

    private static List<String> numbers(String t) {
        List<String> out = new ArrayList<>();
        Matcher m = NUMBER.matcher(t);
        while (m.find()) out.add(m.group());
        java.util.Collections.sort(out);
        return out;
    }
}
