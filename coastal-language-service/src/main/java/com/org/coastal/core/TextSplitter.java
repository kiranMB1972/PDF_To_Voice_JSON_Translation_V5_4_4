package com.org.coastal.core;

import java.util.ArrayList;
import java.util.List;

/** Cuts a text into pieces of at most {@code max} characters at sentence ends, remembering the white space that followed each piece so the translation can be put back together the same way. */
public final class TextSplitter {

    private TextSplitter() { }

    public record Piece(String text, String after) { }

    private static boolean sentenceEnd(char c) { return c == '.' || c == '!' || c == '?' || c == '\u0964' || c == '\u0965' || c == '\u061F' || c == '\u06D4' || c == '\n'; }

    public static List<Piece> split(String text, int max) {
        List<Piece> out = new ArrayList<>();
        if (text == null || text.isBlank()) {
            return out;
        }
        int limit = Math.max(50, max);
        List<String[]> units = new ArrayList<>();                          // {text, whitespace that follows}
        int i = 0, n = text.length();
        while (i < n) {
            int j = i;
            while (j < n) {
                char c = text.charAt(j);
                j++;
                if (sentenceEnd(c)) {
                    break;
                }
            }
            int e = j;
            while (e > i && Character.isWhitespace(text.charAt(e - 1))) {
                e--;
            }
            int w = j;
            while (w < n && Character.isWhitespace(text.charAt(w))) {
                w++;
            }
            units.add(new String[]{text.substring(i, e), text.substring(e, w)});
            i = w;
        }
        StringBuilder cur = new StringBuilder();
        String curAfter = "";
        for (String[] u : units) {
            String body = u[0], ws = u[1];
            while (body.length() > limit) {                                  // a sentence longer than the limit is cut at a space
                if (cur.length() > 0) {
                    out.add(new Piece(cur.toString(), curAfter));
                    cur.setLength(0);
                    curAfter = "";
                }
                int cut = body.lastIndexOf(' ', limit);
                if (cut < limit / 3) {
                    cut = limit;
                }
                out.add(new Piece(body.substring(0, cut), body.length() > cut && body.charAt(cut) == ' ' ? " " : ""));
                body = body.substring(cut).stripLeading();
            }
            if (body.isEmpty()) {
                if (cur.length() > 0) {
                    curAfter = curAfter + ws;
                }
                continue;
            }
            if (cur.length() > 0 && cur.length() + curAfter.length() + body.length() > limit) {
                out.add(new Piece(cur.toString(), curAfter));
                cur.setLength(0);
                curAfter = "";
            }
            if (cur.length() > 0) {
                cur.append(curAfter);
            }
            cur.append(body);
            curAfter = ws;
        }
        if (cur.length() > 0) {
            out.add(new Piece(cur.toString(), curAfter));
        }
        return out;
    }
}
