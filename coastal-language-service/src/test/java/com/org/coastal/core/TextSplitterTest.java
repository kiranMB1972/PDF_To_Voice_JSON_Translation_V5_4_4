package com.org.coastal.core;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class TextSplitterTest {

    private static String rejoin(List<TextSplitter.Piece> ps) {
        StringBuilder sb = new StringBuilder();
        ps.forEach(p -> sb.append(p.text()).append(p.after()));
        return sb.toString();
    }

    @Test
    void piecesStayWithinTheLimitAndKeepTheTextAndLineBreaks() {
        String text = "One sentence here. ".repeat(40) + "\n\nSecond paragraph.\nThird line \u0964 \u0938\u093E\u0928\u094D\u0924\u093F.";
        List<TextSplitter.Piece> ps = TextSplitter.split(text, 120);
        assertTrue(ps.stream().allMatch(p -> p.text().length() <= 120));
        assertEquals(text.strip(), rejoin(ps).strip());
    }

    @Test
    void aVeryLongSentenceIsCutAtSpaces() {
        String text = "word ".repeat(100).strip();
        List<TextSplitter.Piece> ps = TextSplitter.split(text, 100);
        assertTrue(ps.size() >= 5);
        assertTrue(ps.stream().allMatch(p -> p.text().length() <= 100));
        assertEquals(text, rejoin(ps).strip());
    }

    @Test
    void blankGivesNothing() { assertTrue(TextSplitter.split("   ", 100).isEmpty()); }
}
