package com.org.pdfplatform.humanvoice;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import java.util.stream.IntStream;

/**
 * V5.3.1 - the shared, stateless planning step of the two human-voice services (female / male): cuts a text into sentences and gives every sentence a speed / pitch multiplier and a breath.
 * What differs between a woman's and a man's narration is only the {@link Shape} each service passes in - the planner itself knows nothing about gender.
 */
final class HumanVoicePlanner {

    /** alt = how far the pitch drifts up / down from sentence to sentence; question / exclaim = the lift; stopFall = pitch drop at a full stop (a firm, finishing tone); extraPause = longer breath at a full stop. */
    record Shape(double alt, double question, double exclaim, double stopFall, int extraPause) { }

    private static final Pattern SENTENCE = Pattern.compile("[^.!?\\u061F\\u0964\\u0965\\u06D4\\u2026]+[.!?\\u061F\\u0964\\u0965\\u06D4\\u2026]*\\s*");

    private HumanVoicePlanner() { }

    static List<VoicePiece> plan(String text, VoiceProfile p, Shape sh) {
        if (text == null || text.isBlank()) {
            return List.of();
        }
        List<String> sentences = new ArrayList<>();
        Matcher m = SENTENCE.matcher(text.strip());
        while (m.find()) {
            if (!m.group().isBlank()) {
                sentences.add(m.group().strip());
            }
        }
        double e = Math.max(0, Math.min(2.5, p.expressive()));
        return IntStream.range(0, sentences.size()).mapToObj(i -> piece(sentences.get(i), i, e, p, sh)).collect(Collectors.toList());
    }

    private static VoicePiece piece(String s, int i, double e, VoiceProfile p, Shape sh) {
        String t = s.replaceAll("[\"')\\]\\s]+$", "");
        char last = t.isEmpty() ? ' ' : t.charAt(t.length() - 1);
        double rate = 1.0, pitch = 1 + (i % 2 == 1 ? -sh.alt() : sh.alt()) * e;
        int pause = 0;
        if (last == '?' || last == '؟') { pitch += sh.question() * e; rate -= 0.02 * e; pause = 260; }
        else if (last == '!') { pitch += sh.exclaim() * e; rate += 0.02 * e; pause = 240; }
        else if (".।॥۔…".indexOf(last) >= 0) { pitch -= sh.stopFall(); pause = 200 + sh.extraPause(); }
        else if (",;:،".indexOf(last) >= 0) { pause = 90; }
        if (t.length() > 160) { rate -= 0.02 * e; }
        double r = Math.max(0.85, Math.min(1.15, rate)), pi = Math.max(0.85, Math.min(1.15, pitch));
        return new VoicePiece(s, Math.round(r * 1000) / 1000.0, Math.round(pi * 1000) / 1000.0, p.gap() + (int) Math.round(pause * Math.min(e, 1.8)));
    }

    static String key(String lang, Map<String, VoiceProfile> table) {
        String k = lang == null ? "" : lang.toLowerCase(Locale.ROOT).split("[-_]")[0];
        return table.containsKey(k) ? k : "all";
    }
}
