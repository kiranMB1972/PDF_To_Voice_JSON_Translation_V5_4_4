package com.org.pdfplatform.pdf;

import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ReadableTextTest {

    private static final String HEADER = "Marusinchana - Student Activity Book - Class 10 - English";
    private static final String DOTS = "........................................................";

    /** n pages that share a header, a watermark and a scan prompt, each with its own sentences. */
    private static List<String> workbook(String... bodies) {
        List<String> pages = new ArrayList<>();
        int n = 1;
        for (String body : bodies) {
            pages.add(HEADER + "\n@KTBS \nNOT TO BE REPUBLISHED\n" + body + "\nScan for additional learning\n" + n++);
        }
        return pages;
    }

    private static List<String> five() {
        return workbook(
                "Read the passage about the harvest festival and answer the questions.\n" + DOTS + "\n" + DOTS,
                "Write a short paragraph about your favourite season.\n" + DOTS,
                DOTS + "\n" + DOTS + "\n" + DOTS,
                "Rearrange the jumbled words to make meaningful sentences.\n1.\nthe monkey is sitting\n2.\non the tall tree",
                "Choose the correct option and complete each sentence below.");
    }

    @Test
    void answerLinesWatermarkHeaderScanPromptAndPageNumbersAreAllRemoved() {
        List<String> c = ReadableText.clean(five());
        for (String page : c) {
            assertFalse(page.contains("...."), page);
            assertFalse(page.contains("KTBS"), page);
            assertFalse(page.toUpperCase().contains("REPUBLISHED"), page);
            assertFalse(page.contains("Student Activity Book"), page);
            assertFalse(page.contains("Scan for additional learning"), page);
        }
        assertEquals("Read the passage about the harvest festival and answer the questions.", c.get(0));
        assertEquals("Write a short paragraph about your favourite season.", c.get(1));
    }

    @Test
    void aPageThatIsOnlyAnswerLinesHasNoReadableText() {
        assertEquals("", ReadableText.clean(five()).get(2));
        assertEquals(4, ReadableText.clean(five()).stream().filter(p -> !p.isEmpty()).count());
    }

    @Test
    void inlineBlanksAreSpokenAsBlankAndTrailingAnswerSpaceVanishes() {
        List<String> c = ReadableText.clean(List.of("This is a picture of ...................... festival. There are ...... children and many lamps.\nWhat is the festival called? ........................."));
        assertEquals("This is a picture of blank festival. There are blank children and many lamps.\nWhat is the festival called?", c.get(0));
    }

    @Test
    void indicTextGetsAPauseInsteadOfTheWordBlank() {
        String kannada = "\u0C88 \u0CAD\u0CBE\u0C97\u0CA6\u0CB2\u0CCD\u0CB2\u0CBF \u0CB8\u0CB0\u0CBF\u0CAF\u0CBE\u0CA6 \u0CAA\u0CA6\u0CB5\u0CA8\u0CCD\u0CA8\u0CC1 \u0C86\u0CAF\u0CCD\u0C95\u0CC6\u0CAE\u0CBE\u0CA1\u0CBF \u0CB8\u0CC1\u0C82\u0CA6\u0CB0 \u0CB5\u0CBE\u0C95\u0CCD\u0CAF \u0CAA\u0CC2\u0CB0\u0CC8\u0CB8\u0CBF";
        String out = ReadableText.clean(List.of(kannada.replace("\u0CAA\u0CA6\u0CB5\u0CA8\u0CCD\u0CA8\u0CC1", "............. \u0CAA\u0CA6\u0CB5\u0CA8\u0CCD\u0CA8\u0CC1"))).get(0);
        assertTrue(out.contains("\u2026"), out);
        assertFalse(out.contains("blank"), out);
    }

    @Test
    void aRealEllipsisOfThreeDotsIsKeptInProse() {
        assertEquals("He waited... and then he left the room quietly.", ReadableText.clean(List.of("He waited... and then he left the room quietly.")).get(0));
    }

    @Test
    void numberedLabelsStayWithTheirTextAndBrokenSentencesAreJoined() {
        String out = ReadableText.clean(List.of("a)\nWhat is this picture about and who is in it?\nThe monkey is sitting on the tall\ntree near the river bank.\nb)\nName three animals in the picture please.")).get(0);
        assertEquals("a) What is this picture about and who is in it?\nThe monkey is sitting on the tall tree near the river bank.\nb) Name three animals in the picture please.", out);
    }

    @Test
    void wordsHyphenatedAtALineEndAreMended() {
        assertEquals("Education is the most powerful weapon we can use.", ReadableText.clean(List.of("Educa-\ntion is the most powerful weapon we can use.")).get(0));
    }

    @Test
    void aLoneNumberAtTheTopOrBottomIsAPageNumberButNumberedItemsStay() {
        String out = ReadableText.clean(List.of("12\nChoose the right answer and write it in your notebook now.\n1.\nThe sun rises in the east every single morning.\n2.\nWater boils at one hundred degrees Celsius here.\niv")).get(0);
        assertFalse(out.startsWith("12"), out);
        assertFalse(out.endsWith("iv"), out);
        assertTrue(out.contains("1. The sun rises"), out);
        assertTrue(out.contains("2. Water boils"), out);
    }

    @Test
    void shortDocumentsDoNotLoseRepeatedSentencesAsHeaders() {
        List<String> two = List.of("Read carefully. Then answer the questions that follow below.", "Read carefully. Then answer the questions that follow below.");
        assertEquals("Read carefully. Then answer the questions that follow below.", ReadableText.clean(two).get(0));
    }

    @Test
    void aRepeatedLineOnAQuarterOfThePagesIsFurnitureButAUniqueOneIsNot() {
        List<String> pages = new ArrayList<>();
        for (int i = 0; i < 8; i++) {
            pages.add((i < 3 ? "Remember to write neatly in your notebook\n" : "") + "Unique sentence number " + "abcdefgh".charAt(i) + " with enough words to read aloud.");
        }
        List<String> c = ReadableText.clean(pages);
        assertFalse(c.get(0).contains("Remember to write neatly"), c.get(0));   // 3 of 8 pages = 37%: boilerplate
        assertTrue(c.get(7).contains("Unique sentence number h"));
    }

    @Test
    void readableMeansEnoughWordsAndLetters() {
        assertFalse(ReadableText.isReadable(""));
        assertFalse(ReadableText.isReadable("Page 5"));
        assertFalse(ReadableText.isReadable("a b c d e f"));
        assertTrue(ReadableText.isReadable("Hello gold world, this is a page."));
    }

    @Test
    void emptyAndNullInputAreHandled() {
        assertEquals(List.of(""), ReadableText.clean(List.of("")));
        List<String> withNull = new ArrayList<>();
        withNull.add(null);
        assertEquals(List.of(""), ReadableText.clean(withNull));
        assertTrue(ReadableText.clean(List.of()).isEmpty());
    }
}
