package com.org.pdfplatform.pdf;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class TextQualityTest {

    // lines copied from a real legacy-Kannada-font PDF (what the reader used to show as "text to read")
    private static final String NUDI_JUNK = String.join("\n",
            "@ B \u25A1\u0CA0\u0CA4\u25A1 \u0CB0\u0C9C\u0CB3 \u25A1\u0C97\u0CB0\u0CA6\u0CB6\u0CB0\u0CA8 \u25A1 \u25A1 \u25A1 \u0C9C\u0CC6 \u25A1 \u00C3 \u00C3 \u25A1 , . . .",
            "\u0CA7 . . , . \u00D0 \u25A1\u0CAA\u0CA1\u25A1 \u0CB2 \u0CB0\u0CC6\u0CA1 \u0CA0\u25A1 \u0CC6\u0CAE\u0C82\u0CB0 \u0CB6\u0CC6\u0CB3\u0CB5\u0C82\u0CB0 \u0CAC\u0CBF. \u0C8E\u25A1 .",
            "\u0C8E\u25A1 \u0CC6 \u0C8E\u0CB5\u0CBE\u0CCA\u0CB0\u0CCB\u0CB3 \u0CB9\u0CA3\u0C82 \u0CC1\u0CAA\u00A3\u0CCA\u00CD\u0CB8\u0C95\u0CB0\u0CC1, \u0CB8\u00B2\u0CAF\u0C95",
            "\u00CE\u0CBF\u0CC7\u25A1\u0CB6\u0C95\u0CB0\u0CC1, \u0C9A\u00AC\u0CC7\u0CB2\u00A7\u0CBE\u0C97 \u0CA1\u0CAF\u0CCA \u00A6\u0CC6\u0C82\u0C97\u0CB3\u25A1\u0CC1 \u0C89\u0CA4\u00C3\u0CB0",
            "\u00AA\u00C0\u00AA\u00C0\u00C9\u00C6\u00F8\u00FA\u00C3\u00D9\u00C0\u00CE vA\u00C0\u00AE.\u00B6\u00C6\u25A1\u0CCA\u00E8PA\u00C4.\u0CAE \u00AA\u0CA4\u00C0\u00C4v\u0CBE\u00C0\u00C4\u00C4 \u00AA\u00DB f\u00AC\u00AF \u00D0 \u00C9\u00E8 \u00C9\u0CCA");

    private static final String CLEAN_KN = "\u0CA8\u0CAE\u0CB8\u0CCD\u0C95\u0CBE\u0CB0 \u0C87\u0CA6\u0CC1 \u0C92\u0C82\u0CA6\u0CC1 \u0CAA\u0CB0\u0CC0\u0C95\u0CCD\u0CB7\u0CC6 \u0CAA\u0CA0\u0CCD\u0CAF. \u0CB5\u0CBF\u0CA6\u0CCD\u0CAF\u0CBE\u0CB0\u0CCD\u0CA5\u0CBF\u0C97\u0CB3\u0CC1 \u0CB6\u0CBE\u0CB2\u0CC6\u0C97\u0CC6 \u0CB9\u0CCB\u0C97\u0CC1\u0CA4\u0CCD\u0CA4\u0CBE\u0CB0\u0CC6.\n\u0CB8\u0CC2\u0CB0\u0CCD\u0CAF \u0CAC\u0CC6\u0CB3\u0C97\u0CCD\u0C97\u0CC6 \u0CAE\u0CC2\u0CA1\u0CC1\u0CA4\u0CCD\u0CA4\u0CBE\u0CA8\u0CC6. \u0CB9\u0CC2\u0CB5\u0CC1\u0C97\u0CB3\u0CC1 \u0C85\u0CB0\u0CB3\u0CC1\u0CA4\u0CCD\u0CA4\u0CB5\u0CC6.";

    @Test
    void theRealLegacyKannadaJunkIsRecognisedAsGarbledAndNothingIsShown() {
        var a = TextQuality.assess(NUDI_JUNK);
        assertTrue(a.garbled(), "reason: " + a.reason());
        assertEquals("", a.text(), "junk is never handed on");
        assertEquals("kan", a.ocrLang(), "the page is read by picture in Kannada");
    }

    @Test
    void cleanKannadaPassesUntouched() {
        var a = TextQuality.assess(CLEAN_KN);
        assertFalse(a.garbled());
        assertEquals(CLEAN_KN, a.text());
        assertEquals(0, a.removedLines());
    }

    @Test
    void cleanTextOfEveryScriptPasses() {
        String[] ok = {
                "\u0928\u092E\u0938\u094D\u0924\u0947, \u092F\u0939 \u090F\u0915 \u092A\u0930\u0940\u0915\u094D\u0937\u093E \u0939\u0948\u0964 \u092C\u091A\u094D\u091A\u0947 \u0938\u094D\u0915\u0942\u0932 \u091C\u093E\u0924\u0947 \u0939\u0948\u0902\u0964",
                "\u0BB5\u0BA3\u0B95\u0BCD\u0B95\u0BAE\u0BCD, \u0B87\u0BA4\u0BC1 \u0B92\u0BB0\u0BC1 \u0BA4\u0BC7\u0BB0\u0BCD\u0BB5\u0BC1. \u0BAE\u0BBE\u0BA3\u0BB5\u0BB0\u0BCD\u0B95\u0BB3\u0BCD \u0BAA\u0BB3\u0BCD\u0BB3\u0BBF\u0B95\u0BCD\u0B95\u0BC1 \u0B9A\u0BC6\u0BB2\u0BCD\u0B95\u0BBF\u0BB1\u0BBE\u0BB0\u0BCD\u0B95\u0BB3\u0BCD.",
                "\u0C28\u0C2E\u0C38\u0C4D\u0C15\u0C3E\u0C30\u0C02, \u0C07\u0C26\u0C3F \u0C12\u0C15 \u0C2A\u0C30\u0C40\u0C15\u0C4D\u0C37. \u0C2A\u0C3F\u0C32\u0C4D\u0C32\u0C32\u0C41 \u0C2A\u0C3E\u0C20\u0C36\u0C3E\u0C32\u0C15\u0C41 \u0C35\u0C46\u0C33\u0C4D\u0C24\u0C3E\u0C30\u0C41.",
                "\u0D28\u0D2E\u0D38\u0D4D\u0D15\u0D3E\u0D30\u0D02, \u0D07\u0D24\u0D4A\u0D30\u0D41 \u0D2A\u0D30\u0D40\u0D15\u0D4D\u0D37\u0D2F\u0D3E\u0D23\u0D4D. \u0D15\u0D41\u0D1F\u0D4D\u0D1F\u0D3F\u0D15\u0D7E \u0D38\u0D4D\u0D15\u0D42\u0D33\u0D3F\u0D7D \u0D2A\u0D4B\u0D15\u0D41\u0D28\u0D4D\u0D28\u0D41.",
                "\u0627\u0633\u0644\u0627\u0645 \u0639\u0644\u06CC\u06A9\u0645\u060C \u06CC\u06C1 \u0627\u06CC\u06A9 \u0627\u0645\u062A\u062D\u0627\u0646 \u06C1\u06D2\u06D4 \u0628\u0686\u06D2 \u0627\u0633\u06A9\u0648\u0644 \u062C\u0627\u062A\u06D2 \u06C1\u06CC\u06BA\u06D4",
                "The quick brown fox jumps over the lazy dog. Price: \u20B9500 \u2013 \u201Cquoted\u201D text, 25\u00B0C, \u03BCm and \u03C0 are symbols.",
                "L'\u00E9l\u00E8ve a \u00E9crit une phrase tr\u00E8s longue \u00E0 l'\u00E9cole, et le ma\u00EEtre l'a corrig\u00E9e avec soin. Caf\u00E9, \u00E7a va\u00A0?",
                "El ni\u00F1o est\u00E1 aqu\u00ED y la se\u00F1ora ense\u00F1a a los ni\u00F1os en la escuela del pueblo. \u00BFC\u00F3mo est\u00E1s?"};
        for (String t : ok) {
            var a = TextQuality.assess(t);
            assertFalse(a.garbled(), "wrongly garbled: " + t + " / " + a.reason());
            assertEquals(0, a.removedLines(), t);
            assertEquals(t, a.text());
        }
    }

    @Test
    void aWholeLatin1NoisePageFromALegacyFontIsGarbled() {
        String noise = "\u00AA\u00C0i\u00C1\u00A4\u00F0\u00AA\u00C0 \u00B1\u00C0\u00E1\u00A4\u00F0 \u00C3\u00DA\u00C0\u00A4\u00E8\u00C0 \u00AA\u00C0i\u00C1\u00A4\u00F0\u00AA\u00C0 \u00B1\u00C0\u00E1\u00A4\u00F0 \u00C3\u00DA\u00C0\u00A4\u00E8\u00C0 \u00AA\u00C0i\u00C1\u00A4\u00F0\u00AA\u00C0";
        var a = TextQuality.assess(noise);
        assertTrue(a.garbled(), a.reason());
        assertEquals("", a.ocrLang(), "language unknown: the page asks which language to read");
    }

    @Test
    void privateUseAndReplacementGlyphsAreGarbled() {
        var a = TextQuality.assess("\u0C95\u0CA8\u0CCD\u0CA8\u0CA1 \uE001\uE002\uE003 \uFFFD\uFFFD \uE010\uE011 \u0CAA\u0CA0\u0CCD\u0CAF \uE020\uE021\uE022");
        assertTrue(a.garbled());
        assertEquals("kan", a.ocrLang());
    }

    @Test
    void oneBadLineInAGoodPageIsDroppedAndTheRestIsKept() {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < 12; i++) sb.append(CLEAN_KN.split("\n")[i % 2]).append('\n');
        sb.append("\u0CA0\u25A1\u00C3\u00C0\u00AA\u00A4\u00C9\u0CB3\u25A1 \u00CE\u00D0\u00F8\n");
        var a = TextQuality.assess(sb.toString());
        assertFalse(a.garbled());
        assertEquals(1, a.removedLines());
        assertFalse(a.text().contains("\u00C3"));
        assertTrue(a.text().contains("\u0CA8\u0CAE\u0CB8\u0CCD\u0C95\u0CBE\u0CB0"));
    }

    @Test
    void worksheetBlanksAreNotJunk() {
        String t = "\u0CB8\u0CC2\u0CB0\u0CCD\u0CAF \u0CAC\u0CC6\u0CB3\u0C97\u0CCD\u0C97\u0CC6 \u0CAE\u0CC2\u0CA1\u0CC1\u0CA4\u0CCD\u0CA4\u0CBE\u0CA8\u0CC6 \u25A1\u25A1\u25A1\u25A1\u25A1 \u0C85\u0CB0\u0CB3\u0CC1\u0CA4\u0CCD\u0CA4\u0CB5\u0CC6 ________ \u0CAE\u0CA4\u0CCD\u0CA4\u0CC1 \u2500\u2500\u2500\u2500\u2500";
        var a = TextQuality.assess(t);
        assertFalse(a.garbled(), a.reason());
        assertEquals(0, a.removedLines());
    }

    @Test
    void tinyOrEmptyInputIsLeftAlone() {
        assertEquals("", TextQuality.assess(null).text());
        assertEquals("", TextQuality.assess("   ").text());
        assertEquals("12", TextQuality.assess("12").text());
        assertFalse(TextQuality.assess("\u00C3\u00C3").garbled(), "too short to judge");
    }
}
