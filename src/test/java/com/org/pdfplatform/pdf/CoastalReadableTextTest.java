package com.org.pdfplatform.pdf;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** V4.4.3: Marathi / Sanskrit / Konkani / Arabic / Persian pages - page numbers in their own digits, verse ends. */
class CoastalReadableTextTest {

    private static final String MARATHI_1 = "\u092E\u093E\u091D\u093E \u0926\u0947\u0936 \u092D\u093E\u0930\u0924 \u0906\u0939\u0947 \u0906\u0923\u093F \u092E\u0932\u093E \u092E\u093E\u091D\u094D\u092F\u093E \u0926\u0947\u0936\u093E\u091A\u093E \u0916\u0942\u092A \u0905\u092D\u093F\u092E\u093E\u0928 \u0906\u0939\u0947 \u0936\u093E\u0933\u093E \u0906\u0935\u0921\u0924\u0947";
    private static final String ARABIC_1 = "\u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0639\u0631\u0628\u064A\u0629 \u0647\u064A \u0644\u063A\u0629 \u062C\u0645\u064A\u0644\u0629 \u0641\u064A \u0627\u0644\u0639\u0627\u0644\u0645 \u0648\u0647\u064A \u0644\u063A\u0629 \u0627\u0644\u0642\u0631\u0622\u0646 \u0627\u0644\u0643\u0631\u064A\u0645";

    @Test
    void aPageNumberInDevanagariOrArabicIndicDigitsIsNotReadAloud() {
        String m2 = MARATHI_1 + " \u0928\u0947\u0939\u092E\u0940", m3 = MARATHI_1 + " \u0906\u0908", a2 = ARABIC_1 + " \u0648\u0627\u0644\u0633\u0644\u0627\u0645";   // distinct pages: a line repeated on many pages is a running header and is dropped
        List<String> out = ReadableText.clean(List.of(
                MARATHI_1 + "\n\u0967\u0968", "\u0969\u096A\n" + m2, m3, "\u0660\u0661\n" + ARABIC_1, a2 + "\n\u06F3\u06F4"));
        assertFalse(out.get(0).contains("\u0967\u0968"), out.get(0));
        assertFalse(out.get(1).contains("\u0969\u096A"), out.get(1));
        assertFalse(out.get(3).contains("\u0660\u0661"), out.get(3));
        assertFalse(out.get(4).contains("\u06F3\u06F4"), out.get(4));
        assertTrue(out.get(2).contains("\u092E\u093E\u091D\u093E"));
        assertTrue(out.get(3).contains("\u0627\u0644\u0639\u0631\u0628\u064A\u0629"));
    }

    @Test
    void theEndOfASanskritVerseKeepsTheNextVerseOnItsOwnLine() {
        String v1 = "\u0927\u0930\u094D\u092E\u0915\u094D\u0937\u0947\u0924\u094D\u0930\u0947 \u0915\u0941\u0930\u0941\u0915\u094D\u0937\u0947\u0924\u094D\u0930\u0947 \u0938\u092E\u0935\u0947\u0924\u093E \u092F\u0941\u092F\u0941\u0924\u094D\u0938\u0935\u0903 \u0965";
        String v2 = "\u092E\u093E\u092E\u0915\u093E\u0903 \u092A\u093E\u0923\u094D\u0921\u0935\u093E\u0936\u094D\u091A\u0948\u0935 \u0915\u093F\u092E\u0915\u0941\u0930\u094D\u0935\u0924 \u0938\u0902\u091C\u092F";
        String out = ReadableText.clean(List.of(v1 + "\n" + v2)).get(0);
        assertEquals(2, out.split("\n").length, out);
    }

    @Test
    void anUrduSentenceEndStopsTheJoining() {
        String a = "\u06CC\u06C1 \u0627\u06CC\u06A9 \u06A9\u062A\u0627\u0628 \u06C1\u06D2 \u062C\u0648 \u0628\u0686\u0648\u06BA \u06A9\u06D2 \u0644\u06CC\u06D2 \u0644\u06A9\u06BE\u06CC \u06AF\u0626\u06CC \u06C1\u06D2\u06D4";
        String b = "\u06A9\u062A\u0627\u0628 \u0628\u06C1\u062A \u0627\u0686\u06BE\u06CC \u06C1\u06D2 \u0627\u0648\u0631 \u0628\u0686\u06D2 \u0627\u0633\u06D2 \u067E\u0691\u06BE\u062A\u06D2 \u06C1\u06CC\u06BA";
        assertEquals(2, ReadableText.clean(List.of(a + "\n" + b)).get(0).split("\n").length);
    }
}
