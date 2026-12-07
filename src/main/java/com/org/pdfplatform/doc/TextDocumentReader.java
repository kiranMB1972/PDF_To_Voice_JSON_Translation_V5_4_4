package com.org.pdfplatform.doc;

import com.org.pdfplatform.exception.ErrorCodeModel;
import com.org.pdfplatform.exception.InvalidPdfException;
import com.org.pdfplatform.model.DocumentAnalysisModel;
import com.org.pdfplatform.model.PageModel;
import com.org.pdfplatform.model.TextBlockModel;
import com.org.pdfplatform.pdf.ScriptNormalizer;
import com.org.pdfplatform.pdf.TextQuality;
import com.org.pdfplatform.translate.ScriptDetector;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * Word (.docx), RTF and plain text -> the SAME analysis the PDF reader gives (pages, readable text, detected language), so everything after "Analyze"
 * (translation to any other language, the voice, the background jobs) works exactly as for a PDF.
 * These files have no fixed pages: a page break in the file (or a form feed) starts a new page, otherwise the text is divided at paragraph ends into
 * reading pages of about {@value #TARGET_CHARS} characters. Pure Java apart from the model records.
 */
public final class TextDocumentReader {

    public static final int TARGET_CHARS = 1800;
    private static final int HARD_CHARS = 3500;

    private TextDocumentReader() { }

    public static DocumentAnalysisModel read(byte[] bytes, String fileName, DocumentFormat format, int maxPages, int maxChars) {
        String text;
        try {
            text = switch (format) {
                case DOCX -> DocxTextExtractor.extract(bytes);
                case XLSX -> XlsxTextExtractor.extract(bytes);                     // V5.3.3.3
                case RTF -> RtfTextExtractor.extract(bytes);
                default -> PlainTextDecoder.decode(bytes);
            };
        } catch (IOException | RuntimeException e) {
            throw new InvalidPdfException(ErrorCodeModel.INVALID_PDF, "This file could not be read as a " + label(format) + " file",
                    "Open it in its program (Word, Excel, WordPad ...) and save it again as .docx, .xlsx, .rtf, .txt or PDF, then choose the new file.", e);
        }
        text = ScriptNormalizer.normalize(text);
        List<String> raw = pages(text);
        raw = com.org.pdfplatform.legacy.NudiConverter.repairPages(raw);      // V5.3.3.1: a Word / text file typed in Nudi / Baraha becomes Unicode Kannada
        List<PageModel> pages = new ArrayList<>(raw.size());
        List<String> skipped = new ArrayList<>();
        StringBuilder sample = new StringBuilder();
        int readable = 0, garbled = 0, chars = 0, notRead = 0, junkLines = 0;
        boolean truncated = false;
        for (int i = 0; i < raw.size(); i++) {
            int seq = i + 1;
            if (truncated || seq > maxPages) {
                truncated = true;
                pages.add(new PageModel(seq, false, List.of(TextBlockModel.notRead())));
                notRead++;
                continue;
            }
            TextQuality.Assessment a = TextQuality.assess(raw.get(i));
            if (a.garbled()) {
                garbled++;
                pages.add(new PageModel(seq, false, List.of(TextBlockModel.imageOnly())));
                continue;
            }
            String clean = tidy(a.text());
            if (letters(clean) < 2) {
                pages.add(new PageModel(seq, false, List.of(TextBlockModel.imageOnly())));
                continue;
            }
            if (chars + clean.length() > maxChars) {
                truncated = true;
                pages.add(new PageModel(seq, false, List.of(TextBlockModel.notRead())));
                notRead++;
                continue;
            }
            chars += clean.length();
            readable++;
            junkLines += a.removedLines();
            if (sample.length() < 4000) {
                sample.append(clean, 0, Math.min(clean.length(), 1500)).append('\n');
            }
            pages.add(new PageModel(seq, true, List.of(TextBlockModel.text(clean))));
        }
        if (pages.isEmpty()) {
            pages.add(new PageModel(1, false, List.of(TextBlockModel.imageOnly())));
            skipped.add("This " + label(format) + " file has no text (only pictures, or it is empty)");
        }
        if (garbled > 0) {
            skipped.add(garbled + " page(s) use an old non-Unicode font (legacy Nudi/Baraha-type fonts): their text is junk, so it is not shown or read. "
                    + "Save the file as a PDF and Analyze the PDF - then \"Read by picture (OCR)\" can read those pages from their image");
        }
        if (junkLines > 0) {
            skipped.add(junkLines + " junk line(s) (symbols and boxes from a damaged text) were removed from readable pages");
        }
        if (notRead > 0) {
            skipped.add(notRead + " page(s) were not read because the " + maxChars + " character limit was reached");
        }
        return new DocumentAnalysisModel(UUID.randomUUID().toString(), fileName == null || fileName.isBlank() ? "document" : fileName, pages.size(), readable,
                ScriptDetector.detectSource(sample.toString()), truncated, chars, pages, skipped);
    }

    static String label(DocumentFormat f) {
        return switch (f) {
            case DOCX -> "Word (.docx)";
            case XLSX -> "Excel (.xlsx)";
            case RTF -> "RTF";
            default -> "text";
        };
    }

    /** The text split into reading pages: at the file's own page breaks, and long stretches at paragraph / sentence ends. */
    static List<String> pages(String text) {
        List<String> out = new ArrayList<>();
        if (text == null || text.isBlank()) {
            return out;
        }
        for (String block : text.split("\f")) {
            if (block.isBlank()) {
                continue;
            }
            StringBuilder cur = new StringBuilder();
            for (String line : block.split("\n")) {
                String l = line.strip();
                if (l.isEmpty()) {
                    continue;
                }
                for (String piece : cut(l)) {
                    if (cur.length() > 0 && cur.length() + 1 + piece.length() > HARD_CHARS) {
                        out.add(cur.toString());
                        cur.setLength(0);
                    }
                    if (cur.length() > 0) {
                        cur.append('\n');
                    }
                    cur.append(piece);
                    if (cur.length() >= TARGET_CHARS) {
                        out.add(cur.toString());
                        cur.setLength(0);
                    }
                }
            }
            if (cur.length() > 0) {
                out.add(cur.toString());
            }
        }
        return out;
    }

    /** A paragraph longer than the hard limit is cut at a sentence end (danda, full stop, ? ! ؟ ۔) or, failing that, at a space. */
    private static List<String> cut(String paragraph) {
        List<String> parts = new ArrayList<>();
        String rest = paragraph;
        while (rest.length() > HARD_CHARS) {
            int at = -1;
            for (int i = HARD_CHARS - 1; i > HARD_CHARS / 2; i--) {
                char c = rest.charAt(i);
                if (c == '.' || c == '!' || c == '?' || c == '\u0964' || c == '\u0965' || c == '\u061F' || c == '\u06D4') {
                    at = i + 1;
                    break;
                }
            }
            if (at < 0) {
                at = rest.lastIndexOf(' ', HARD_CHARS);
                if (at < HARD_CHARS / 3) {
                    at = HARD_CHARS;
                }
            }
            parts.add(rest.substring(0, at).strip());
            rest = rest.substring(at).strip();
        }
        if (!rest.isEmpty()) {
            parts.add(rest);
        }
        return parts;
    }

    private static String tidy(String s) {
        StringBuilder sb = new StringBuilder();
        for (String line : s.split("\n")) {
            String l = line.replaceAll("[ \\t\\u00A0]+", " ").strip();
            if (!l.isEmpty()) {
                if (sb.length() > 0) {
                    sb.append('\n');
                }
                sb.append(l);
            }
        }
        return sb.toString();
    }

    private static int letters(String s) {
        int n = 0;
        for (int i = 0; i < s.length(); i++) {
            if (Character.isLetter(s.charAt(i))) {
                n++;
            }
        }
        return n;
    }
}
