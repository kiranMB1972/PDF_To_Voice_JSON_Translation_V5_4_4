package com.org.pdfplatform.pdf;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class CoastalTextQualityTest {

    private static final String JUNK = "\u00E4\u00F6\u00FC\u00E4\u00F6\u00FC\u00A2\u00A3\u00A4\u00A5";
    private static final String ARABIC = "\u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0639\u0631\u0628\u064A\u0629 \u0647\u064A \u0644\u063A\u0629 \u062C\u0645\u064A\u0644\u0629 \u0641\u064A \u0627\u0644\u0639\u0627\u0644\u0645";
    private static final String PERSIAN = "\u0627\u06CC\u0646 \u06CC\u06A9 \u06A9\u062A\u0627\u0628 \u0627\u0633\u062A \u06A9\u0647 \u0628\u0631\u0627\u06CC \u06A9\u0648\u062F\u06A9\u0627\u0646 \u0646\u0648\u0634\u062A\u0647 \u0634\u062F\u0647 \u0627\u0633\u062A";
    private static final String URDU = "\u06CC\u06C1 \u0627\u06CC\u06A9 \u06A9\u062A\u0627\u0628 \u06C1\u06D2 \u062C\u0648 \u0628\u0686\u0648\u06BA \u06A9\u06D2 \u0644\u06CC\u06D2 \u0644\u06A9\u06BE\u06CC \u06AF\u0626\u06CC \u06C1\u06D2";

    @Test
    void cleanArabicPersianAndUrduPagesAreNotJunk() {
        for (String t : new String[]{ARABIC, PERSIAN, URDU}) {
            assertFalse(TextQuality.assess(t).garbled(), t);
        }
    }

    @Test
    void aJunkPageGetsTheRightPictureReadingLanguage() {
        assertEquals("ara", TextQuality.assess(ARABIC + " " + JUNK + "\n" + ARABIC).ocrLang());
        assertEquals("fas", TextQuality.assess(PERSIAN + " " + JUNK + "\n" + PERSIAN).ocrLang());
        assertEquals("urd", TextQuality.assess(URDU + " " + JUNK + "\n" + URDU).ocrLang());
        assertTrue(TextQuality.assess(ARABIC + " " + JUNK + "\n" + ARABIC).garbled());
    }
}
