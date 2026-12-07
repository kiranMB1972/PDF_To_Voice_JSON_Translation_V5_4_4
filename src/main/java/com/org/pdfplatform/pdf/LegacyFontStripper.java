package com.org.pdfplatform.pdf;

import com.org.pdfplatform.legacy.LegacyFontRegistry;
import com.org.pdfplatform.legacy.LegacyFontRegistry.Family;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.font.PDFont;
import org.apache.pdfbox.text.PDFTextStripper;
import org.apache.pdfbox.text.TextPosition;
import org.apache.pdfbox.util.Matrix;

import java.io.IOException;
import java.util.HashMap;
import java.util.IdentityHashMap;
import java.util.List;
import java.util.Map;

/**
 * V5.3.3.1 - the same text stripper as before (sorted by position), but it looks at the FONT of every word:
 * <ul>
 *   <li>a word set in a legacy font that has a converter (Nudi / Baraha = Kannada script) is marked while the page is written and converted to Unicode when the
 *       page is complete ({@link #finish}) - a whole run of such words at once, so a justified line whose letters the PDF spaced apart ("PÉ ÆAqÀÄ") is joined
 *       before it is converted; the English page numbers in Times / Arial are never touched;</li>
 *   <li>a word set in a legacy font WITHOUT a converter (Tamil, Telugu, Malayalam, Odia, Kruti Dev, InPage ...) is left as it is, but it is counted:
 *       {@link #pageHint()} then tells the reader that the page is old-font junk and which language to read it in by picture (OCR);</li>
 *   <li>DIAGONAL text is skipped: it is a watermark ("@KTBS NOT TO BE REPUBLISHED" runs across every Karnataka text book page at 45 degrees). Its letters used to
 *       land in the middle of the real words ("ಗುSಂಡಪ್ಪ") and on page 1 as "ED SH BL EP ...". Text at 0 / 90 / 180 / 270 degrees is kept as before.</li>
 * </ul>
 * Every other word goes out exactly as before. Cost: one map lookup per word (the font name is matched once per font object).
 * Not thread-safe (like PDFTextStripper itself): one instance per worker.
 */
public class LegacyFontStripper extends PDFTextStripper {

    /** What the fonts of one page said: the OCR language, and whether most letters were in an old font that could not be converted. */
    public record PageHint(String ocrLang, boolean junk, String family, int converted) {
        public static final PageHint NONE = new PageHint("", false, "", 0);
    }

    /** Private-use marks around converter text while the page is being written; they never leave this class. */
    static final char OPEN = '', CLOSE = '';

    private final Map<PDFont, Family> fontCache = new IdentityHashMap<>();
    private final Map<Family, Integer> letters = new HashMap<>();
    private Family pageConverter;                                               // the converter family used on this page (Nudi / Baraha)
    private int allLetters;
    private int convertedLetters;
    private int skippedDiagonal;
    /** the order in which the page's content stream drew each letter: an old font is TYPED in that order, the position sort can mix up its stacked glyphs */
    private final Map<TextPosition, Integer> drawOrder = new IdentityHashMap<>();
    private int drawn;

    public LegacyFontStripper() {
        super();
    }

    @Override
    protected void startPage(PDPage page) throws IOException {
        letters.clear();
        allLetters = 0;
        convertedLetters = 0;
        skippedDiagonal = 0;
        pageConverter = null;
        drawOrder.clear();
        drawn = 0;
        super.startPage(page);
    }

    /** A watermark at an angle is not part of the page's text. */
    @Override
    protected void processTextPosition(TextPosition text) {
        if (text != null && diagonal(text)) {
            skippedDiagonal++;
            return;
        }
        if (text != null) {
            drawOrder.put(text, drawn++);
        }
        super.processTextPosition(text);
    }

    static boolean diagonal(TextPosition t) {
        try {
            Matrix m = t.getTextMatrix();
            if (m == null) {
                return false;
            }
            double deg = Math.toDegrees(Math.atan2(m.getShearY(), m.getScaleX()));
            double off = Math.abs(deg % 90.0);
            off = Math.min(off, 90.0 - off);
            return off > 8.0;                                                    // 45 degrees and the like; small slants (italic, scans) stay
        } catch (RuntimeException e) {
            return false;
        }
    }

    private Family familyOf(TextPosition p) {
        PDFont f = p == null ? null : p.getFont();
        if (f == null) {
            return null;
        }
        if (fontCache.containsKey(f)) {
            return fontCache.get(f);
        }
        Family fam;
        try {
            fam = LegacyFontRegistry.find(f.getName());
        } catch (RuntimeException e) {
            fam = null;                                                         // a damaged font dictionary: treat as a normal font
        }
        fontCache.put(f, fam);
        return fam;
    }

    @Override
    protected void writeString(String text, List<TextPosition> positions) throws IOException {
        String safe;
        try {
            safe = convertWord(text, positions);
        } catch (RuntimeException e) {
            safe = text;                    // V5.3.3.2: the font logic can never break a page - the plain text goes out as before
        }
        super.writeString(safe, positions);
    }

    /** The text of one word as it should be written (marked for conversion, re-ordered, or unchanged). */
    private String convertWord(String text, List<TextPosition> positions) {
        if (text == null || text.isEmpty() || positions == null || positions.isEmpty()) {
            return text;
        }
        allLetters += countVisible(text);
        Family first = familyOf(positions.get(0));
        boolean same = true;
        for (int i = 1; i < positions.size() && same; i++) {
            same = familyOf(positions.get(i)) == first;
        }
        if (same) {
            return first == null ? text : mark(first.convertible() ? typed(text, positions) : text, first);
        }
        // a word in two fonts (a Kannada word with a symbol from another font) - marked run by run
        StringBuilder out = new StringBuilder(text.length() + 8), run = new StringBuilder();
        Family runFam = familyOf(positions.get(0));
        for (TextPosition p : positions) {
            Family f = familyOf(p);
            if (f != runFam) {
                out.append(runFam == null ? run : mark(run.toString(), runFam));
                run.setLength(0);
                runFam = f;
            }
            run.append(p.getUnicode() == null ? "" : p.getUnicode());
        }
        out.append(runFam == null ? run : mark(run.toString(), runFam));
        return out.toString();
    }

    /**
     * The letters of one old-font word in the order they were TYPED (drawn). Nudi stacks a vowel sign or a conjunct on the letter before it at nearly the same
     * x position; sorting by position then swapped them ("¥ÉÆæ" came out as "¥ÆÉæ" = ಪೂೆ instead of ಪ್ರೊ). Falls back to the given text when an order is missing.
     */
    private String typed(String text, List<TextPosition> positions) {
        if (positions.size() < 2) {
            return text;
        }
        TextPosition[] arr = positions.toArray(new TextPosition[0]);
        StringBuilder plain = new StringBuilder(text.length());
        for (TextPosition p : arr) {
            Integer o = drawOrder.get(p);
            if (o == null || p.getUnicode() == null) {
                return text;
            }
            plain.append(p.getUnicode());
        }
        if (!plain.toString().equals(text)) {
            return text;                                                        // the word text is not simply its letters (ligature / normalised): leave it
        }
        java.util.Arrays.sort(arr, java.util.Comparator.comparingInt(p -> drawOrder.get(p)));
        StringBuilder out = new StringBuilder(text.length());
        for (TextPosition p : arr) {
            out.append(p.getUnicode());
        }
        return out.toString();
    }

    private String mark(String s, Family fam) {
        if (s.isEmpty()) {
            return s;
        }
        int v = countVisible(s);
        letters.merge(fam, v, Integer::sum);
        if (!fam.convertible()) {
            return s;
        }
        if (hasUnicodeScript(s)) {
            return s;                       // V5.3.3.2 safety: text that already holds Indian / Arabic letters is Unicode - never converted, whatever the font is called
        }
        convertedLetters += v;
        if (pageConverter == null) {
            pageConverter = fam;
        }
        return OPEN + s + CLOSE;
    }

    /**
     * The text of the page just read, ready to use: the marked runs are converted (neighbouring runs on one line, with only spaces between them, are converted
     * together so letters that the PDF spaced apart are joined), the marks are removed. Call it on the result of getText for ONE page.
     */
    public String finish(String pageText) {
        if (pageText == null || pageText.indexOf(OPEN) < 0) {
            return pageText;
        }
        try {
            return finishMarked(pageText);
        } catch (RuntimeException e) {             // V5.3.3.2: never break a page - remove the marks, keep the text
            return pageText.replace(String.valueOf(OPEN), "").replace(String.valueOf(CLOSE), "");
        }
    }

    private String finishMarked(String pageText) {
        // CLOSE + spaces/tabs + OPEN = one run
        String s = pageText.replaceAll(CLOSE + "([ \\t\\u00A0]*)" + OPEN, "$1");
        Family fam = pageConverter;
        StringBuilder out = new StringBuilder(s.length());
        int i = 0;
        while (i < s.length()) {
            int o = s.indexOf(OPEN, i);
            if (o < 0) {
                out.append(s, i, s.length());
                break;
            }
            out.append(s, i, o);
            int c = s.indexOf(CLOSE, o + 1);
            if (c < 0) {
                c = s.length();
            }
            String run = s.substring(o + 1, c);
            out.append(fam != null && fam.convertible() ? fam.converter().apply(run) : run);
            i = Math.min(s.length(), c + 1);
        }
        String r = out.toString();
        return r.indexOf(OPEN) >= 0 || r.indexOf(CLOSE) >= 0 ? r.replace(String.valueOf(OPEN), "").replace(String.valueOf(CLOSE), "") : r;
    }

    static boolean hasUnicodeScript(String s) {
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if ((c >= 0x0900 && c <= 0x0DFF) || (c >= 0x0600 && c <= 0x06FF)) {
                return true;
            }
        }
        return false;
    }

    private static int countVisible(String s) {
        int n = 0;
        for (int i = 0; i < s.length(); i++) {
            if (!Character.isWhitespace(s.charAt(i))) {
                n++;
            }
        }
        return n;
    }

    /** The hint for the page that was just read (call after getText for one page). */
    public PageHint pageHint() {
        if (letters.isEmpty() || allLetters == 0) {
            return PageHint.NONE;
        }
        Family best = null;
        int bestN = 0, unconverted = 0;
        for (Map.Entry<Family, Integer> e : letters.entrySet()) {
            if (e.getValue() > bestN) {
                best = e.getKey();
                bestN = e.getValue();
            }
            if (!e.getKey().convertible() && e.getKey().junkWhenNotConverted()) {
                unconverted += e.getValue();
            }
        }
        boolean junk = unconverted * 2 >= allLetters && unconverted >= 20;     // most of the page is in an old font that has no converter
        return new PageHint(best == null ? "" : best.ocrLang(), junk, best == null ? "" : best.family(), convertedLetters);
    }

    /** Diagonal (watermark) letters skipped on the page just read - for tests and logs. */
    public int skippedDiagonal() {
        return skippedDiagonal;
    }
}
