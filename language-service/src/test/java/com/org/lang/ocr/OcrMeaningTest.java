package com.org.lang.ocr;

import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** V5.3.3.3 - the meaning gate on real lines read from the owner's sample books (BooksRepo, Dec 3 2026: LKG Kannada / Maths / English, 10th Maths / SS). */
class OcrMeaningTest {

    private static final Set<String> KN = Set.of("ಚುಕ್ಕಿಗಳನ್ನು", "ಸೇರಿಸಿ", "ದಿನಾಂಕ", "ಚಟುವಟಿಕೆ", "ವಿದ್ಯಾರ್ಥಿ", "ಅಭ್ಯಾಸ", "ಪುಸ್ತಕ", "ತರಗತಿ", "ಸಮಾಜ", "ವಿಜ್ಞಾನ");
    private static final Set<String> EN = Set.of("look", "at", "the", "picture", "teacher's", "signature", "and", "date", "aa", "rt", "fe", "circle", "different");
    private static final OcrMeaning.Lookup DICT = (lang, w) -> "kn".equals(lang) ? KN.contains(w) : "en".equals(lang) ? EN.contains(w.toLowerCase()) : null;

    private static String gate(String text) { return OcrMeaning.filter(text, List.of("kn"), DICT).text(); }

    @Test
    void realLinesStay() {
        String t = "ಚುಕ್ಕಿಗಳನ್ನು ಸೇರಿಸಿ, ಅದರಂತೆ ಬರೆಯೋಣ.\nLook at the picture.\nTeacher's Signature\nಅರಿಯುವರು\n23123 x 1000\n6, 13, 20, 12, 8, 15, 10";
        assertEquals(t, gate(t));
    }

    @Test
    void drawingsTracingDotsAndBrokenLettersGo() {
        assertEquals("", gate("ri AA AAA"));                               // "AA" is in the English list as an abbreviation - capitals out of a drawing are no proof
        assertEquals("", gate("——— A A A RT A A"));
        assertEquals("", gate("ಬ ಪ ಪ್‌್ಪಪ್ಪಪಅ ಬು EE EE EF TE EE Ep"));     // halant on a halant: not a word
        assertEquals("", gate("೨ 34 3 3 3೬ 30 ೨೬ 3 35 353434"));
        assertEquals("", gate("ತರರಗರ] 8 0.8 8.0 8 8 8 0 8 8.0 8 8 8. 8.4 8 0 8. 8.0 8 2.2"));
    }

    @Test
    void drawingCapitalsAreCutOffAGoodLine() {
        assertEquals("ಮರುಸಿಂಚನ — ವಿದ್ಯಾರ್ಥಿ ಅಭ್ಯಾಸ ಪುಸ್ತಕ, 10ನೇ ತರಗತಿ, ಸಮಾಜ ವಿಜ್ಞಾನ", gate("EEE ಮರುಸಿಂಚನ — ವಿದ್ಯಾರ್ಥಿ ಅಭ್ಯಾಸ ಪುಸ್ತಕ, 10ನೇ ತರಗತಿ, ಸಮಾಜ ವಿಜ್ಞಾನ"));
    }

    @Test
    void aLetterChartIsReadOnceATracingRowNot() {
        assertEquals("ಅ\nಆ\nಇ", gate("ಅ\nಆ\nಇ\nಅ"));
        String tracing = "ರೆ\nರೆ\nರೆ\nರೆ\nರೆ\nಸ\nತ\nದಿನಾಂಕ";
        String out = gate(tracing);
        assertFalse(out.contains("ರೆ"), out);
        assertTrue(out.endsWith("ದಿನಾಂಕ"), out);
        assertEquals("", gate("ಲ"), "one stray letter on a busy page is a mark, not a letter chart");
    }

    @Test
    void withoutADictionaryOnlyThePlainRulesApply() {
        OcrMeaning.Report r = OcrMeaning.filter("Circle the different picture\nKEKE EK", List.of("kn"), null);
        assertEquals("Circle the different picture", r.text());
        assertEquals(2, r.linesIn());
        assertEquals(1, r.linesKept());
    }
}
