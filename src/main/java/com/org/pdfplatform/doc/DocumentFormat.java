package com.org.pdfplatform.doc;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Locale;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * What an uploaded file really is, from its first bytes (a renamed file is not fooled) and, only when the bytes say nothing, from its extension.
 * PDF, Word (.docx), Excel (.xlsx, V5.3.3.3), RTF and plain text are read; the old binary Word (.doc), other zip packages and unknown binaries are reported as unsupported.
 */
public enum DocumentFormat {
    PDF, DOCX, RTF, TXT, DOC_LEGACY, UNSUPPORTED,
    /** V5.3.3.3: Excel workbook (.xlsx) - read by {@link XlsxTextExtractor}. */
    XLSX;

    public static DocumentFormat detect(byte[] b, String fileName) {
        String ext = extension(fileName);
        if (b == null || b.length == 0) {
            return ext.equals("docx") ? DOCX : ext.equals("xlsx") ? XLSX : ext.equals("rtf") ? RTF : ext.equals("txt") ? TXT : PDF;
        }
        int head = Math.min(b.length, 1024);
        if (indexOf(b, "%PDF", head) >= 0) {
            return PDF;
        }
        if (b.length >= 4 && b[0] == 'P' && b[1] == 'K' && b[2] == 3 && b[3] == 4) {
            if (zipHasEntry(b, "word/document.xml")) {
                return DOCX;
            }
            return zipHasEntry(b, "xl/workbook.xml") ? XLSX : UNSUPPORTED;       // V5.3.3.3: Excel. OLD: ... ? DOCX : UNSUPPORTED;
        }
        if (b.length >= 8 && (b[0] & 0xFF) == 0xD0 && (b[1] & 0xFF) == 0xCF && (b[2] & 0xFF) == 0x11 && (b[3] & 0xFF) == 0xE0) {
            return DOC_LEGACY;
        }
        int i = 0;
        if (b.length >= 3 && (b[0] & 0xFF) == 0xEF && (b[1] & 0xFF) == 0xBB && (b[2] & 0xFF) == 0xBF) {
            i = 3;
        }
        while (i < head && (b[i] == ' ' || b[i] == '\t' || b[i] == '\r' || b[i] == '\n')) {
            i++;
        }
        if (i + 5 <= b.length && b[i] == '{' && b[i + 1] == '\\' && b[i + 2] == 'r' && b[i + 3] == 't' && b[i + 4] == 'f') {
            return RTF;
        }
        if (ext.equals("pdf")) {
            return PDF;                                              // not a PDF inside: the PDF reader gives its usual "not a readable PDF" answer
        }
        if (looksLikeText(b)) {
            return TXT;
        }
        return UNSUPPORTED;
    }

    static String extension(String fileName) {
        if (fileName == null) {
            return "pdf";
        }
        String n = fileName.strip().toLowerCase(Locale.ROOT);
        int dot = n.lastIndexOf('.');
        return dot < 0 ? "pdf" : n.substring(dot + 1);
    }

    private static int indexOf(byte[] b, String s, int limit) {
        outer:
        for (int i = 0; i + s.length() <= limit; i++) {
            for (int j = 0; j < s.length(); j++) {
                if (b[i + j] != s.charAt(j)) {
                    continue outer;
                }
            }
            return i;
        }
        return -1;
    }

    private static boolean zipHasEntry(byte[] b, String name) {
        try (ZipInputStream z = new ZipInputStream(new ByteArrayInputStream(b))) {
            ZipEntry e;
            int n = 0;
            while ((e = z.getNextEntry()) != null && n++ < 2000) {
                if (e.getName().equals(name)) {
                    return true;
                }
            }
        } catch (IOException e) {
            return false;
        }
        return false;
    }

    /** UTF-16 with a byte order mark, or bytes without NUL / control characters in the first 4 KB. */
    private static boolean looksLikeText(byte[] b) {
        if (b.length >= 2 && (((b[0] & 0xFF) == 0xFF && (b[1] & 0xFF) == 0xFE) || ((b[0] & 0xFF) == 0xFE && (b[1] & 0xFF) == 0xFF))) {
            return true;
        }
        int n = Math.min(b.length, 4096), bad = 0;
        for (int i = 0; i < n; i++) {
            int c = b[i] & 0xFF;
            if (c == 0 || (c < 0x09) || (c > 0x0D && c < 0x20 && c != 0x1B)) {
                bad++;
            }
        }
        return bad == 0;
    }
}
