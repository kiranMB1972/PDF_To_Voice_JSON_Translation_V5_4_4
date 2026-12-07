package com.org.pdfplatform.pdf;

import com.org.pdfplatform.exception.ErrorCodeModel;
import com.org.pdfplatform.exception.InvalidPdfException;
import com.org.pdfplatform.model.DocumentAnalysisModel;
import com.org.pdfplatform.model.PageModel;
import com.org.pdfplatform.model.TextBlockModel;
import com.org.pdfplatform.translate.ScriptDetector;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.encryption.InvalidPasswordException;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * Lightweight PDF -> JSON: text only, page by page.
 *  - picture/scan pages are tagged IMAGE_ONLY and are never spoken (the old build spoke "[Scanned]"),
 *  - pages whose font cannot be decoded are tagged GARBLED_FONT instead of reading nonsense aloud,
 *  - nothing is invented: the old BharathaVani reader inserted made-up "Marusinchana ..." sentences into empty pages,
 *  - EVERY page is read (the old pdf-voice build stopped at page 20), up to the character limit - and that limit is reported.
 */
@Component
public class PdfReaderModel {

    /** V4.4.4.4.2: set only in the editions that always filter (School / Elders / Youth); null = no server-side filter (General edition: the page's Audience list decides). */
    private FamilyFilter filter;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    public void setEdition(com.org.pdfplatform.edition.EditionConfig edition) {
        this.filter = edition != null && edition.forceFilter() ? edition.filter() : null;
    }

    private boolean blocked(String text) { return filter != null && filter.blocks(text); }

    public DocumentAnalysisModel read(byte[] pdfBytes, String fileName, int maxPages, int maxChars) {
        return read(pdfBytes, fileName, maxPages, maxChars, Integer.MAX_VALUE);
    }

    /**
     * V4.4.4.4.1: the same reading, but only the FIRST {@code firstPages} pages are extracted (the RabbitMQ page-load job sends them to the page at once,
     * the whole document follows). totalPages is the real page count; the pages list holds only the pages that were read. With Integer.MAX_VALUE this is
     * exactly the reading above (that method now calls this one).
     */
    public DocumentAnalysisModel read(byte[] pdfBytes, String fileName, int maxPages, int maxChars, int firstPages) {
        try (PDDocument doc = Loader.loadPDF(pdfBytes)) {
            int total = doc.getNumberOfPages();
            if (total > maxPages) {
                throw new InvalidPdfException(ErrorCodeModel.TOO_MANY_PAGES,
                        "This PDF has " + total + " pages (limit " + maxPages + ")",
                        "Split the book into parts and read one part at a time.");
            }
            // 1) the raw text of every page, 2) ReadableText keeps only what a person would read aloud (no dotted answer lines,
            //    watermark, running headers/footers, page numbers, scan prompts); a page with nothing left has no readable text.
            // V4.4.4.4.2: pages are read IN PARALLEL (PageTextExtractor); only the first `firstPages` pages when the page-load job asks (V4.4.4.4.1)
            int upTo = Math.min(total, Math.max(1, firstPages));
            /* V5.3.3.1: the fonts of every page are looked at while reading - Nudi / Baraha (Kannada script) words come back as Unicode Kannada, old Tamil / Telugu /
               Malayalam / Odia / Kruti Dev / InPage fonts are noted (hints) so such a page goes to "Read N pages by picture" in its OWN language. V5.3.3 line kept:
            List<String> raw = PageTextExtractor.extract(pdfBytes, doc, upTo); */
            List<LegacyFontStripper.PageHint> hints = new ArrayList<>(upTo);
            List<String> raw = PageTextExtractor.extract(pdfBytes, doc, upTo, hints);
            raw = repairNudiGuessing(raw, hints);
            /* V5.3.1: pages typeset in the old font Shree-Dev (the government Sanskrit books) are turned into Unicode Devanagari BEFORE the junk check, so they are readable text
               (shown in Devanagari, read by the Hindi voice) and no longer GARBLED_FONT. Only a page that looks like old-font text AND converts into mostly Devanagari is changed;
               every other page (English, Unicode Kannada, real pictures) goes on exactly as before. A true scan with no text layer still goes to the OCR picture reading. */
            raw = com.org.pdfplatform.legacy.ShreeDevConverter.repairPages(raw);
            // TextQuality first: a legacy-font page (junk mixed into the letters) is never shown or read - it is marked GARBLED_FONT with the language to read it by
            // picture; a page with only a few bad lines just loses those lines. ReadableText then removes answer lines, headers, page numbers.
            List<TextQuality.Assessment> quality = new ArrayList<>(total);
            List<String> forClean = new ArrayList<>(total);
            for (String r : raw) {
                TextQuality.Assessment a = TextQuality.assess(r);
                quality.add(a);
                forClean.add(a.garbled() ? "" : a.text());
            }
            List<String> cleaned = ReadableText.clean(forClean);

            List<PageModel> pages = new ArrayList<>(upTo);
            int readable = 0, imageOnly = 0, noReadable = 0, garbled = 0, notRead = 0, chars = 0, junkLines = 0, converted = 0;
            java.util.Map<String, Integer> ocrVotes = new java.util.HashMap<>();
            StringBuilder sample = new StringBuilder();
            boolean truncated = false;
            for (int i = 1; i <= upTo; i++) {
                String rawText = raw.get(i - 1);
                String text = cleaned.get(i - 1);
                if (truncated) {
                    pages.add(new PageModel(i, false, List.of(TextBlockModel.notRead())));
                    notRead++;
                } else if (rawText.isEmpty()) {
                    pages.add(new PageModel(i, false, List.of(TextBlockModel.imageOnly())));
                    imageOnly++;
                } else if (quality.get(i - 1).garbled() || looksGarbled(rawText) || fontSaysJunk(hint(hints, i), rawText)) {
                    String ocr = ocrFor(quality.get(i - 1).ocrLang(), hint(hints, i));      // V5.3.3.1: the font name gives the language when the letters cannot
                    pages.add(new PageModel(i, false, List.of(TextBlockModel.garbled(ocr))));
                    garbled++;
                    if (!ocr.isEmpty()) {
                        ocrVotes.merge(ocr, 1, Integer::sum);
                    }
                } else if (text.isEmpty()) {
                    pages.add(new PageModel(i, false, List.of(TextBlockModel.imageOnly())));       // only answer lines / headers / numbers
                    noReadable++;
                } else if (chars + text.length() > maxChars) {
                    truncated = true;
                    pages.add(new PageModel(i, false, List.of(TextBlockModel.notRead())));
                    notRead++;
                } else {
                    chars += text.length();
                    readable++;
                    if (hint(hints, i).converted() > 0) {
                        converted++;
                    }
                    junkLines += quality.get(i - 1).removedLines();
                    if (sample.length() < 4000) {
                        sample.append(text, 0, Math.min(text.length(), 1500)).append('\n');
                    }
                    pages.add(blocked(text) ? new PageModel(i, false, List.of(TextBlockModel.blocked())) : new PageModel(i, true, List.of(TextBlockModel.text(text))));
                }
            }
            List<String> skipped = new ArrayList<>();
            if (imageOnly > 0) {
                skipped.add(imageOnly + " of " + total + " page(s) are pictures or scans with no text and are skipped when reading aloud");
            }
            if (noReadable > 0) {
                skipped.add(noReadable + " page(s) have no readable text (only pictures, answer lines, headers or page numbers) and are skipped");
            }
            if (garbled > 0) {
                String best = ocrVotes.entrySet().stream().max(java.util.Map.Entry.comparingByValue()).map(java.util.Map.Entry::getKey).orElse("");
                skipped.add(garbled + " page(s) use an old non-Unicode font (legacy Nudi/Baraha-type fonts): their text layer is junk, so it is not shown or read. "
                        + "Press \"Read by picture (OCR)\" to read these pages from their image" + (best.isEmpty() ? "" : " (language " + best + ")"));
            }
            if (converted > 0) {
                skipped.add(converted + " page(s) typed in the old Nudi / Baraha font were turned into Unicode Kannada and are read as text");
            }
            if (junkLines > 0) {
                skipped.add(junkLines + " junk line(s) (symbols and boxes from a damaged text layer) were removed from readable pages");
            }
            if (notRead > 0) {
                skipped.add(notRead + " page(s) were not read because the " + maxChars + " character limit was reached");
            }
            return new DocumentAnalysisModel(UUID.randomUUID().toString(), fileName, total, readable,
                    ScriptDetector.detectSource(sample.toString()), truncated, chars, pages, skipped);
        } catch (InvalidPasswordException e) {
            throw new InvalidPdfException(ErrorCodeModel.PASSWORD_PROTECTED, "This PDF is password protected",
                    "Remove the password in a PDF tool, then upload it again.", e);
        } catch (IOException e) {
            throw new InvalidPdfException(ErrorCodeModel.INVALID_PDF, "This file could not be read as a PDF",
                    "Check that the file is a real, undamaged PDF.", e);
        }
    }

    /**
     * V4.4.4.5 - QUICK PREVIEW: only the first pages, until {@code wantReadable} pages with readable text are found (at most {@code scanLimit} pages looked at).
     * Returns the real page count; the pages not looked at yet are tagged PENDING (readable = false) - the full read comes from the background job.
     * The same rules as {@link #read}: picture pages, old-font pages and answer-line pages are never shown as text.
     */
    public DocumentAnalysisModel preview(byte[] pdfBytes, String fileName, int maxPages, int wantReadable, int scanLimit) {
        try (PDDocument doc = Loader.loadPDF(pdfBytes)) {
            int total = doc.getNumberOfPages();
            if (total > maxPages) {
                throw new InvalidPdfException(ErrorCodeModel.TOO_MANY_PAGES,
                        "This PDF has " + total + " pages (limit " + maxPages + ")",
                        "Split the book into parts and read one part at a time.");
            }
            int last = Math.min(total, Math.max(1, scanLimit));
            List<String> raw = new ArrayList<>();
            List<TextQuality.Assessment> quality = new ArrayList<>();
            int found = 0;
            List<LegacyFontStripper.PageHint> hints = new ArrayList<>();
            for (int i = 1; i <= last && found < wantReadable; i++) {               // one page at a time: stop as soon as enough readable pages are in
                List<LegacyFontStripper.PageHint> h1 = new ArrayList<>(1);
                String r = PageTextExtractor.readRange(doc, i, i, h1).get(0);       // V5.3.3.1: font-aware (Nudi -> Unicode Kannada, old-font hints)
                LegacyFontStripper.PageHint ph = h1.isEmpty() ? LegacyFontStripper.PageHint.NONE : h1.get(0);
                if (ph.converted() == 0 && com.org.pdfplatform.legacy.NudiConverter.convertible(r)) {
                    r = com.org.pdfplatform.legacy.NudiConverter.convertGuessing(r);
                }
                hints.add(ph);
                if (com.org.pdfplatform.legacy.ShreeDevConverter.convertible(r)) {
                    r = com.org.pdfplatform.legacy.ShreeDevConverter.convert(r);       // V5.3.1: old-font Shree-Dev page -> Unicode Devanagari (same rule as read())
                }
                TextQuality.Assessment a = TextQuality.assess(r);
                raw.add(r);
                quality.add(a);
                if (!r.isEmpty() && !a.garbled() && !looksGarbled(r) && !fontSaysJunk(ph, r) && ReadableText.isReadable(ReadableText.clean(List.of(a.text())).get(0))) {
                    found++;
                }
            }
            List<String> forClean = new ArrayList<>(raw.size());
            for (int k = 0; k < raw.size(); k++) {
                forClean.add(quality.get(k).garbled() ? "" : quality.get(k).text());
            }
            List<String> cleaned = ReadableText.clean(forClean);
            List<PageModel> pages = new ArrayList<>(total);
            int readable = 0, chars = 0;
            StringBuilder sample = new StringBuilder();
            for (int k = 0; k < raw.size(); k++) {
                int seq = k + 1;
                String rawText = raw.get(k), text = cleaned.get(k);
                if (rawText.isEmpty()) {
                    pages.add(new PageModel(seq, false, List.of(TextBlockModel.imageOnly())));
                } else if (quality.get(k).garbled() || looksGarbled(rawText) || fontSaysJunk(hint(hints, seq), rawText)) {
                    pages.add(new PageModel(seq, false, List.of(TextBlockModel.garbled(ocrFor(quality.get(k).ocrLang(), hint(hints, seq))))));
                } else if (text.isEmpty()) {
                    pages.add(new PageModel(seq, false, List.of(TextBlockModel.imageOnly())));
                } else {
                    readable++;
                    chars += text.length();
                    sample.append(text, 0, Math.min(text.length(), 1500)).append('\n');
                    pages.add(blocked(text) ? new PageModel(seq, false, List.of(TextBlockModel.blocked())) : new PageModel(seq, true, List.of(TextBlockModel.text(text))));
                }
            }
            for (int seq = raw.size() + 1; seq <= total; seq++) {
                pages.add(new PageModel(seq, false, List.of(TextBlockModel.pending())));
            }
            return new DocumentAnalysisModel(UUID.randomUUID().toString(), fileName, total, readable,
                    ScriptDetector.detectSource(sample.toString()), false, chars, pages, List.of());
        } catch (InvalidPasswordException e) {
            throw new InvalidPdfException(ErrorCodeModel.PASSWORD_PROTECTED, "This PDF is password protected",
                    "Remove the password in a PDF tool, then upload it again.", e);
        } catch (IOException e) {
            throw new InvalidPdfException(ErrorCodeModel.INVALID_PDF, "This file could not be read as a PDF",
                    "Check that the file is a real, undamaged PDF.", e);
        }
    }

    /* ------------------------------------------------------------------ V5.3.3.1: old-font helpers (all 15 languages) */

    /** The hint of page {@code seq} (1-based), NONE when there is none. */
    static LegacyFontStripper.PageHint hint(List<LegacyFontStripper.PageHint> hints, int seq) {
        return hints != null && seq >= 1 && seq <= hints.size() && hints.get(seq - 1) != null ? hints.get(seq - 1) : LegacyFontStripper.PageHint.NONE;
    }

    /** The OCR language for a junk page: what the letters said, else what the font said, else "" (the screen then asks). */
    static String ocrFor(String fromLetters, LegacyFontStripper.PageHint h) {
        if (fromLetters != null && !fromLetters.isEmpty()) {
            return fromLetters;
        }
        return h == null ? "" : h.ocrLang();
    }

    /** Nudi pages whose font name was not recognised (renamed / unnamed fonts): converted by the letters alone (English capitals stay English). */
    static List<String> repairNudiGuessing(List<String> raw, List<LegacyFontStripper.PageHint> hints) {
        List<String> out = new ArrayList<>(raw.size());
        for (int i = 0; i < raw.size(); i++) {
            String r = raw.get(i);
            boolean already = hint(hints, i + 1).converted() > 0;
            out.add(!already && com.org.pdfplatform.legacy.NudiConverter.convertible(r) ? com.org.pdfplatform.legacy.NudiConverter.convertGuessing(r) : r);
        }
        return out;
    }

    private static final java.util.Set<String> COMMON_ENGLISH = java.util.Set.of("the", "and", "of", "to", "in", "is", "for", "on", "with", "that", "this", "are", "was",
            "as", "by", "it", "be", "at", "or", "from", "an", "which", "have", "has", "not", "you", "we", "they", "their", "will", "can", "all", "one", "page");

    /**
     * The fonts say most of the page is in an old font that has no converter (Tamil / Telugu / Malayalam / Odia / Kruti Dev ...): the page is junk and goes to
     * "Read N pages by picture" - UNLESS the text plainly reads as English (a font name that only looks like an old Indian font must never hide real English).
     */
    static boolean fontSaysJunk(LegacyFontStripper.PageHint h, String text) {
        if (h == null || !h.junk() || text == null || text.isBlank()) {
            return false;
        }
        int words = 0, english = 0;
        for (String w : text.toLowerCase(java.util.Locale.ROOT).split("[^a-z]+")) {
            if (w.isEmpty()) {
                continue;
            }
            words++;
            if (COMMON_ENGLISH.contains(w)) {
                english++;
            }
        }
        return !(words >= 10 && english * 100 >= words * 12);
    }

    /** More than a quarter of the visible characters are private-use glyphs or replacement characters. */
    static boolean looksGarbled(String text) {
        int visible = 0, bad = 0;
        for (int i = 0; i < text.length(); i++) {
            char c = text.charAt(i);
            if (Character.isWhitespace(c)) {
                continue;
            }
            visible++;
            if (c == '\uFFFD' || (c >= '\uE000' && c <= '\uF8FF')) {
                bad++;
            }
        }
        return visible >= 8 && bad * 4 > visible;
    }
}
