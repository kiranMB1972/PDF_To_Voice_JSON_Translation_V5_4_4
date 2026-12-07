package com.org.lang.ocr;

import java.util.ArrayList;
import java.util.List;
import java.util.function.BiFunction;
import java.util.function.ToDoubleFunction;

/**
 * V4.4.4.4.4 "read it several ways, believe the dictionary": a picture is first read as it is (fast path - a clean page stops here, so ordinary
 * pages cost nothing extra). When the result does not look like real language, the same picture is read again in different views
 * (see ImageVariants) and in the sparse-text layout (psm 11, made for words scattered over a picture), and the reading whose words are most often
 * found in the spelling dictionary of the language wins. The judge is the dictionary that is already part of this service, so there is no guessing and no
 * extra model. The winner's per-line text is then completed with lines that only another view found (never repeated, never in a different order).
 */
public final class OcrEnsemble {

    public record Attempt(String view, int psm, String text, double score, long millis) { }

    public record Outcome(String text, String view, int psm, double score, List<Attempt> attempts, boolean boosted) { }

    /** Reads one picture: (png bytes, psm) -> text. */
    public interface Reader { String read(byte[] image, int psm); }

    static final double GOOD_ENOUGH = 0.72;       // dictionary hit rate at which the first reading is accepted at once
    static final int MIN_LETTERS = 12;

    private final Reader reader;
    private final ToDoubleFunction<String> hitRate;      // text -> share of real words (0..1); may throw / return NaN when the language has no dictionary
    private final int maxViews;

    public OcrEnsemble(Reader reader, ToDoubleFunction<String> hitRate, int maxViews) {
        this.reader = reader;
        this.hitRate = hitRate;
        this.maxViews = Math.max(0, maxViews);
    }

    public Outcome run(byte[] image, int psm, boolean boost) { return run(image, psm, boost, null); }

    /** @param firstText the plain reading when the caller already has it (it is then not read twice); null = read it here. */
    public Outcome run(byte[] image, int psm, boolean boost, String firstText) {
        List<Attempt> log = new ArrayList<>();
        Attempt first;
        if (firstText == null) first = attempt("original", image, psm, log);
        else { first = new Attempt("original", psm, firstText, score(firstText), 0); log.add(first); }
        if (boost && accepted(first) && ImageVariants.isGrid(image)) {                    // V5.3.1: a clean reading of a table is often column by column; speech needs row by row
            Attempt rows = null;
            for (ImageVariants.View v : ImageVariants.layout(image)) if (v.name().equals("grid-removed")) { rows = attempt(v.name(), v.png(), 6, log); break; }
            if (rows != null && letters(rows.text()) >= letters(first.text()) * 0.9 && rows.score() >= first.score() - 0.03)
                return new Outcome(rows.text(), rows.view(), rows.psm(), rows.score(), log, true);
        }
        if (!boost || accepted(first)) return new Outcome(first.text(), first.view(), first.psm(), first.score(), log, false);
        Attempt best = first;
        int sparse = psm == 11 ? 6 : 11;
        best = better(best, attempt("original", image, sparse, log));
        if (!accepted(best)) {                                                            // V5.3.1: grids / frames (spreadsheet, table, notice-board screenshots), table-friendly layouts first
            for (ImageVariants.View v : ImageVariants.layout(image)) {
                for (int lp : new int[]{psm == 6 ? 4 : 6, 4, 11}) {
                    if (lp == psm) continue;
                    best = better(best, attempt(v.name(), v.png(), lp, log));
                    if (accepted(best)) break;
                }
                if (accepted(best)) break;
            }
        }
        if (!accepted(best)) {
            for (ImageVariants.View v : ImageVariants.make(image, maxViews)) {
                best = better(best, attempt(v.name(), v.png(), psm, log));
                if (accepted(best)) break;
            }
            if (!accepted(best)) {                                                            // last resort: the most promising view again in the sparse layout
                Attempt top = null;
                for (Attempt a : log) if (a.psm() == psm && (top == null || a.score() > top.score())) top = a;
                if (top != null && !top.view().equals("original")) {
                    for (ImageVariants.View v : ImageVariants.make(image, maxViews)) if (v.name().equals(top.view())) { best = better(best, attempt(v.name(), v.png(), sparse, log)); break; }
                }
            }
        }
        String merged = complete(best, log);
        return new Outcome(merged, best.view(), best.psm(), best.score(), log, true);
    }

    private boolean accepted(Attempt a) { return letters(a.text()) >= MIN_LETTERS && a.score() >= GOOD_ENOUGH; }

    private Attempt attempt(String view, byte[] png, int psm, List<Attempt> log) {
        long t0 = System.nanoTime();
        String text;
        try { text = reader.read(png, psm); } catch (RuntimeException e) { text = ""; }
        text = text == null ? "" : text;
        if (view.startsWith("grid") || view.startsWith("frame")) text = noBars(text);
        Attempt a = new Attempt(view, psm, text, score(text), (System.nanoTime() - t0) / 1_000_000);
        log.add(a);
        return a;
    }

    /** Dictionary hit rate weighted by how much was read: a short clean fragment must not beat a long, nearly clean reading. */
    double score(String text) {
        int n = letters(text);
        if (n == 0) return 0;
        double hr;
        try { hr = hitRate.applyAsDouble(text); } catch (RuntimeException e) { hr = Double.NaN; }
        if (Double.isNaN(hr)) hr = Math.min(1.0, (double) n / Math.max(1, text.length())) * 0.6;       // no dictionary: share of letters, capped, as a weak judge
        return hr;
    }

    private static int letters(String t) { return (int) t.codePoints().filter(Character::isLetter).count(); }

    /** The better of two attempts: higher dictionary score, but only when it also read a comparable amount (at least 60 % of the letters). */
    private Attempt better(Attempt a, Attempt b) {
        int la = letters(a.text()), lb = letters(b.text());
        if (lb == 0) return a;
        if (la == 0) return b;
        double ea = a.score() * Math.min(1.0, la / (double) Math.max(la, lb) / 0.6), eb = b.score() * Math.min(1.0, lb / (double) Math.max(la, lb) / 0.6);
        return eb > ea ? b : a;
    }

    /** Adds lines that the winner missed but another good view (score >= winner - 0.05, never below 0.5) read, at the position they had. */
    private String complete(Attempt best, List<Attempt> log) {
        List<String> lines = new ArrayList<>(List.of(best.text().split("\\R")));
        for (Attempt a : log) {
            if (a == best || a.score() < Math.max(0.5, best.score() - 0.05)) continue;
            String[] other = a.text().split("\\R");
            for (int i = 0; i < other.length; i++) {
                String l = other[i].strip();
                if (letters(l) < 8 || scoreLine(l) < 0.7 || containsLine(lines, l)) continue;
                int at = Math.min(i, lines.size());
                lines.add(at, other[i]);
            }
        }
        return String.join("\n", lines);
    }

    private double scoreLine(String l) { return score(l); }

    private static boolean containsLine(List<String> lines, String l) {
        String k = key(l);
        for (String s : lines) {
            String t = key(s);
            if (t.equals(k) || (k.length() > 6 && (t.contains(k) || k.contains(t)) && t.length() > 6)) return true;
        }
        return false;
    }

    private static String key(String s) { StringBuilder b = new StringBuilder(); s.codePoints().filter(Character::isLetterOrDigit).forEach(b::appendCodePoint); return b.toString().toLowerCase(); }

    /** V5.3.1: cell borders that survived are read as "|" or "I" at the start / end of a row or alone between cells; they are not words. */
    public static String noBars(String t) {
        return t.replaceAll("(?m)^[|\\[\\]!]+\\s*", "").replaceAll("(?m)\\s*[|\\[\\]!]+$", "").replaceAll("\\s[|]\\s", " ");
    }
}
