package com.org.pdfplatform.cloud;

import java.util.ArrayList;
import java.util.List;

/** Cuts text into pieces of at most {@code max} characters at paragraph ends, then sentence ends, then spaces - never mid-word if avoidable. */
public final class TextSplitter {

    private TextSplitter() { }

    public static List<String> split(String text, int max) {
        List<String> out = new ArrayList<>();
        if (text == null || text.isBlank()) {
            return out;
        }
        StringBuilder cur = new StringBuilder();
        for (String para : text.split("\\n\\s*\\n|\\n")) {
            String p = para.strip();
            if (p.isEmpty()) {
                continue;
            }
            if (p.length() <= max) {
                add(out, cur, p, max);
                continue;
            }
            for (String s : p.split("(?<=[.!?\\u0964\\u0965\\u06D4\\u061F])\\s+")) {
                String rest = s.strip();
                while (rest.length() > max) {
                    int cut = rest.lastIndexOf(' ', max);
                    if (cut < max / 3) {
                        cut = max;
                    }
                    add(out, cur, rest.substring(0, cut).strip(), max);
                    rest = rest.substring(cut).strip();
                }
                if (!rest.isEmpty()) {
                    add(out, cur, rest, max);
                }
            }
        }
        if (cur.length() > 0) {
            out.add(cur.toString());
        }
        return out;
    }

    private static void add(List<String> out, StringBuilder cur, String piece, int max) {
        if (cur.length() > 0 && cur.length() + 1 + piece.length() > max) {
            out.add(cur.toString());
            cur.setLength(0);
        }
        if (cur.length() > 0) {
            cur.append('\n');
        }
        cur.append(piece);
    }
}
