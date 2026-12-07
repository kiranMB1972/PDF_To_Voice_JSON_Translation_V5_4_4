package com.org.pdfplatform.pdf;

import java.text.Normalizer;

/**
 * Makes the extracted text of a page fit to show and to read aloud:
 *  - Arabic / Persian letters stored as PRESENTATION FORMS (U+FB50-FDFF, U+FE70-FEFF: the shaped initial / medial / final glyphs some PDFs keep) are turned
 *    back into the plain letters (NFKC), otherwise a voice cannot read them and a dictionary cannot match them;
 *  - the Arabic elongation stroke (tatweel, U+0640) is removed (it is only decoration);
 *  - Indic text (Devanagari, Kannada ... : Marathi, Konkani, Tulu, Sanskrit) is put in the composed form (NFC) so the same word is always spelled with the same code points.
 * Pure Java, no dependencies.
 */
public final class ScriptNormalizer {

    private ScriptNormalizer() { }

    public static String normalize(String text) {
        if (text == null || text.isEmpty()) {
            return text == null ? "" : text;
        }
        boolean presentation = false, indic = false;
        for (int i = 0; i < text.length(); i++) {
            char c = text.charAt(i);
            if ((c >= 0xFB50 && c <= 0xFDFF) || (c >= 0xFE70 && c <= 0xFEFF)) {
                presentation = true;
            } else if (c >= 0x0900 && c <= 0x0DFF) {
                indic = true;
            }
        }
        String s = text;
        if (presentation) {
            StringBuilder sb = new StringBuilder(s.length());
            StringBuilder run = new StringBuilder();
            for (int i = 0; i < s.length(); i++) {
                char c = s.charAt(i);
                if ((c >= 0xFB50 && c <= 0xFDFF) || (c >= 0xFE70 && c <= 0xFEFF)) {
                    run.append(c);
                } else {
                    if (run.length() > 0) {
                        sb.append(Normalizer.normalize(run, Normalizer.Form.NFKC));
                        run.setLength(0);
                    }
                    sb.append(c);
                }
            }
            if (run.length() > 0) {
                sb.append(Normalizer.normalize(run, Normalizer.Form.NFKC));
            }
            s = sb.toString();
        }
        if (s.indexOf('\u0640') >= 0) {
            s = s.replace("\u0640", "");
        }
        if (indic) {
            s = Normalizer.normalize(s, Normalizer.Form.NFC);
        }
        return s;
    }
}
