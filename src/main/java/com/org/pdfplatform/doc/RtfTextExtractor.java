package com.org.pdfplatform.doc;

import java.io.ByteArrayOutputStream;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Set;

/**
 * Plain text out of an RTF file: paragraphs (\par) become line ends, \page becomes a form feed, unicode escapes (backslash-u plus a number) (how Word writes Kannada, Tamil, Telugu,
 * Malayalam, Hindi, Marathi, Urdu ...) and \'hh bytes (decoded with the file's own code page) become real characters. Font / colour / style tables, headers,
 * footers, pictures and every {\*...} group are skipped. Pure Java.
 */
public final class RtfTextExtractor {

    private RtfTextExtractor() { }

    private static final Set<String> SKIP = Set.of("fonttbl", "colortbl", "stylesheet", "info", "pict", "object", "header", "headerl", "headerr", "headerf", "footer", "footerl",
            "footerr", "footerf", "themedata", "colorschememapping", "latentstyles", "datastore", "listtable", "listoverridetable", "rsidtbl", "generator", "xmlnstbl",
            "filetbl", "revtbl", "pgptbl", "private", "operator", "author", "title", "subject", "keywords", "comment", "company", "manager", "category", "fldinst", "bkmkstart", "bkmkend",
            "shpinst", "falt", "panose", "fcharset", "ftnsep", "ftnsepc", "aftnsep", "aftnsepc", "mmath", "background");

    private static final class State {
        boolean skip;
        int uc = 1;
        Charset cs;

        State copy() {
            State s = new State();
            s.skip = skip;
            s.uc = uc;
            s.cs = cs;
            return s;
        }
    }

    public static String extract(byte[] data) {
        String src = new String(data, StandardCharsets.ISO_8859_1);          // RTF is 7-bit ASCII; anything else is escaped
        StringBuilder out = new StringBuilder();
        ByteArrayOutputStream pending = new ByteArrayOutputStream();           // \'hh bytes waiting for their code page
        Deque<State> stack = new ArrayDeque<>();
        State cur = new State();
        cur.cs = Charset.forName("windows-1252");
        int skipChars = 0;
        int n = src.length();
        boolean firstGroupSeen = false;
        for (int i = 0; i < n; i++) {
            char c = src.charAt(i);
            if (c == '{') {
                flush(pending, out, cur);
                stack.push(cur);
                cur = cur.copy();
                firstGroupSeen = true;
                // {\* ... } : an optional destination - skipped as a whole
                if (i + 2 < n && src.charAt(i + 1) == '\\' && src.charAt(i + 2) == '*') {
                    cur.skip = true;
                }
            } else if (c == '}') {
                flush(pending, out, cur);
                if (!stack.isEmpty()) {
                    cur = stack.pop();
                }
            } else if (c == '\\') {
                if (i + 1 >= n) {
                    break;
                }
                char d = src.charAt(i + 1);
                if (d == '\\' || d == '{' || d == '}') {
                    flush(pending, out, cur);
                    if (!cur.skip && skipChars == 0) {
                        out.append(d);
                    } else if (skipChars > 0) {
                        skipChars--;
                    }
                    i++;
                } else if (d == '\'') {
                    int v = hex(src, i + 2);
                    if (v >= 0) {
                        if (skipChars > 0) {
                            skipChars--;
                        } else if (!cur.skip) {
                            pending.write(v);
                        }
                        i += 3;
                        continue;
                    }
                    i++;
                } else if (d == '~') {
                    flush(pending, out, cur);
                    if (!cur.skip) {
                        out.append('\u00A0');
                    }
                    i++;
                } else if (d == '_') {
                    flush(pending, out, cur);
                    if (!cur.skip) {
                        out.append('\u2011');
                    }
                    i++;
                } else if (d == '-' || d == '|' || d == ':') {
                    i++;
                } else if (d == '\n' || d == '\r') {
                    flush(pending, out, cur);
                    if (!cur.skip) {
                        out.append('\n');
                    }
                    i++;
                } else if (Character.isLetter(d)) {
                    int j = i + 1;
                    while (j < n && Character.isLetter(src.charAt(j))) {
                        j++;
                    }
                    String word = src.substring(i + 1, j);
                    boolean hasParam = false;
                    int param = 0;
                    int k = j;
                    boolean neg = false;
                    if (k < n && src.charAt(k) == '-') {
                        neg = true;
                        k++;
                    }
                    int ds = k;
                    while (k < n && Character.isDigit(src.charAt(k))) {
                        k++;
                    }
                    if (k > ds) {
                        hasParam = true;
                        try {
                            param = Integer.parseInt(src.substring(ds, Math.min(k, ds + 9)));
                        } catch (NumberFormatException e) {
                            param = 0;
                        }
                        if (neg) {
                            param = -param;
                        }
                        j = k;
                    }
                    if (j < n && src.charAt(j) == ' ') {
                        j++;                                        // one space after a control word belongs to it
                    }
                    flush(pending, out, cur);
                    i = j - 1;
                    if (SKIP.contains(word)) {
                        cur.skip = true;
                    }
                    if (cur.skip) {
                        continue;
                    }
                    switch (word) {
                        case "ansicpg" -> cur.cs = charset(param, cur.cs);
                        case "uc" -> cur.uc = Math.max(0, param);
                        case "u" -> {
                            if (skipChars > 0) {
                                skipChars = 0;
                            }
                            int cp = hasParam ? (param < 0 ? param + 65536 : param) : 0;
                            if (cp > 0) {
                                out.append((char) cp);
                            }
                            skipChars = cur.uc;
                        }
                        case "par", "line", "sect", "row" -> out.append('\n');
                        case "page" -> out.append('\f');
                        case "tab", "cell" -> out.append('\t');
                        case "emdash" -> out.append('\u2014');
                        case "endash" -> out.append('\u2013');
                        case "emspace", "enspace", "qmspace" -> out.append(' ');
                        case "bullet" -> out.append('\u2022');
                        case "lquote" -> out.append('\u2018');
                        case "rquote" -> out.append('\u2019');
                        case "ldblquote" -> out.append('\u201C');
                        case "rdblquote" -> out.append('\u201D');
                        default -> { /* formatting: ignored */ }
                    }
                } else {
                    i++;
                }
            } else if (c == '\r' || c == '\n') {
                // line breaks inside RTF source carry no meaning
            } else {
                if (skipChars > 0) {
                    skipChars--;
                    continue;
                }
                flush(pending, out, cur);
                if (!cur.skip && firstGroupSeen) {
                    out.append(c);
                }
            }
        }
        flush(pending, out, cur);
        return out.toString().replaceAll("[ \\t]+\\n", "\n").replaceAll("\\n{3,}", "\n\n").strip();
    }

    private static void flush(ByteArrayOutputStream pending, StringBuilder out, State st) {
        if (pending.size() > 0) {
            out.append(new String(pending.toByteArray(), st.cs));
            pending.reset();
        }
    }

    private static int hex(String s, int at) {
        if (at + 1 >= s.length()) {
            return -1;
        }
        int a = Character.digit(s.charAt(at), 16), b = Character.digit(s.charAt(at + 1), 16);
        return a < 0 || b < 0 ? -1 : a * 16 + b;
    }

    private static Charset charset(int codePage, Charset fallback) {
        try {
            return Charset.forName(codePage == 65001 ? "UTF-8" : "windows-" + codePage);
        } catch (RuntimeException e) {
            try {
                return Charset.forName("cp" + codePage);
            } catch (RuntimeException e2) {
                return fallback;
            }
        }
    }
}
