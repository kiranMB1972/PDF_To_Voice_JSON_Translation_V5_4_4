package com.org.coastal.core;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class IndicScriptTest {

    @Test
    void sanskritVerseInDevanagariBecomesKannadaScript() {
        assertEquals("\u0CB8\u0CB0\u0CCD\u0CB5\u0CC7 \u0CAD\u0CB5\u0CA8\u0CCD\u0CA4\u0CC1 \u0CB8\u0CC1\u0C96\u0CBF\u0CA8\u0C83",
                IndicScript.devanagariToKannada("\u0938\u0930\u094D\u0935\u0947 \u092D\u0935\u0928\u094D\u0924\u0941 \u0938\u0941\u0916\u093F\u0928\u0903", true, true));
    }

    @Test
    void omDigitsAndDandaAreHandled() {
        assertEquals("\u0C93\u0C82", IndicScript.devanagariToKannada("\u0950", true, true));
        assertEquals("\u0CE7\u0CE8\u0CE9", IndicScript.devanagariToKannada("\u0967\u0968\u0969", true, true));
        assertEquals("\u0967", IndicScript.devanagariToKannada("\u0967", false, true), "digits can be left alone");
        assertEquals("\u0C95\u0964", IndicScript.devanagariToKannada("\u0915\u0964", true, true), "the danda is the same in both scripts");
    }

    @Test
    void nuktaAndVedicMarksAreDroppedForReading() {
        assertEquals("\u0C9C", IndicScript.devanagariToKannada("\u095B", true, true));
        assertEquals("\u0C95", IndicScript.devanagariToKannada("\u0915\u0951", true, true));
        assertEquals("\u0C95\u0951", IndicScript.devanagariToKannada("\u0915\u0951", true, false));
    }

    @Test
    void kannadaToDevanagariAndBack() {
        String kn = "\u0C95\u0CA8\u0CCD\u0CA8\u0CA1";
        assertEquals("\u0915\u0928\u094D\u0928\u0921", IndicScript.kannadaToDevanagari(kn, true));
        String verse = "\u0938\u0930\u094D\u0935\u0947 \u092D\u0935\u0928\u094D\u0924\u0941 \u0938\u0941\u0916\u093F\u0928\u0903 \u0967\u0968";
        assertEquals(verse, IndicScript.kannadaToDevanagari(IndicScript.devanagariToKannada(verse, true, true), true), "round trip");
    }

    @Test
    void dravidianShortVowelsSurviveTheRoundTrip() {
        String kn = "\u0C8E\u0C92\u0CC6\u0CCA";                      // short e, short o and their signs
        assertEquals(kn, IndicScript.devanagariToKannada(IndicScript.kannadaToDevanagari(kn, true), true, true));
    }

    @Test
    void otherTextIsLeftAlone() {
        assertEquals("Hello 123 \u0627", IndicScript.devanagariToKannada("Hello 123 \u0627", true, true));
        assertEquals("", IndicScript.devanagariToKannada(null, true, true));
    }

    @Test
    void scriptDetectionAndConvertEntryPoint() {
        assertEquals(IndicScript.Script.DEVANAGARI, IndicScript.detect("\u0938\u0930\u094D\u0935\u0947"));
        assertEquals(IndicScript.Script.KANNADA, IndicScript.detect("\u0C95\u0CA8\u0CCD\u0CA8\u0CA1"));
        assertEquals(IndicScript.Script.ARABIC, IndicScript.detect("\u0627\u0644\u0639\u0631\u0628\u064A\u0629"));
        assertEquals(IndicScript.Script.LATIN, IndicScript.detect("hello"));
        assertEquals("\u0C95", IndicScript.convert("\u0915", "Devanagari", "Kannada", true, true));
        assertEquals("\u0915", IndicScript.convert("\u0C95", "knda", "deva", true, true));
        assertEquals("\u0915", IndicScript.convert("\u0915", "deva", "deva", true, true));
        assertThrows(CoastalException.class, () -> IndicScript.convert("x", "deva", "latin", true, true));
        assertTrue(IndicScript.isTigalari(0x11380));
    }
}
