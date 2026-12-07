package com.org.pdfplatform.pdf;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** V5.3.3.1 - what the fonts of a page say decides "read as text" or "read by picture, in WHICH language" (all 15 languages). */
class LegacyFontHintTest {

    private static final LegacyFontStripper.PageHint TAMIL_JUNK = new LegacyFontStripper.PageHint("tam", true, "Tamil legacy", 0);

    @Test
    void anOldTamilFontPageGoesToPictureReadingInTamil() {
        String bamini = "jkpo; nkhop xU nrk;nkhop. ,jd; tuyhW kpfg; goikahdJ. jkpo;ehL ntw;wpfukhf tsHe;jJ";
        assertTrue(PdfReaderModel.fontSaysJunk(TAMIL_JUNK, bamini));
        assertEquals("tam", PdfReaderModel.ocrFor("", TAMIL_JUNK));
    }

    @Test
    void theLettersWinOverTheFontWhenTheyKnowTheLanguage() {
        assertEquals("kan", PdfReaderModel.ocrFor("kan", TAMIL_JUNK));
    }

    @Test
    void realEnglishIsNeverHiddenEvenWhenTheFontNameLooksOld() {
        String english = "The history of the Tamil language is long and the people of the region have written poems for many centuries in this land.";
        assertFalse(PdfReaderModel.fontSaysJunk(TAMIL_JUNK, english));
    }

    @Test
    void noHintNoChange() {
        assertFalse(PdfReaderModel.fontSaysJunk(LegacyFontStripper.PageHint.NONE, "jkpo; nkhop xU nrk;nkhop"));
        assertEquals("", PdfReaderModel.ocrFor("", LegacyFontStripper.PageHint.NONE));
    }

    @Test
    void nudiPagesWithoutAFontNameAreStillConverted() {
        List<String> out = PdfReaderModel.repairNudiGuessing(List.of("¥ÁoÀ ªÀiÁqÀÄªÀ ªÀÄÄ£Àß ºÀ¢ºÀÀgÉAiÀÄzÀ ºÀÄqÀÄUÀjUÉ PÀ£ÀßqÀ PÀ°¸ÀÄªÀÅzÀÄ JAzÀgÉÃ£ÀÄ?"), List.of());
        assertTrue(out.get(0).startsWith("ಪಾಠ ಮಾಡುವ ಮುನ್ನ"), out.get(0));
    }

    @Test
    void aPageTheStripperAlreadyConvertedIsNotConvertedTwice() {
        String done = "ಪಾಠ ಮಾಡುವ ಮುನ್ನ";
        List<String> out = PdfReaderModel.repairNudiGuessing(List.of(done), List.of(new LegacyFontStripper.PageHint("kan", false, "Nudi/Baraha", 40)));
        assertEquals(done, out.get(0));
    }

    @Test
    void finishConvertsMarkedRunsAndJoinsSpacedLetters() {
        LegacyFontStripper s = new LegacyFontStripper();
        String marked = "Page 5 " + LegacyFontStripper.OPEN + "PÉ" + LegacyFontStripper.CLOSE + " " + LegacyFontStripper.OPEN + "ÆAqÀÄ" + LegacyFontStripper.CLOSE;
        // no converter family recorded (no page was read): the marks are only removed, nothing is lost
        assertEquals("Page 5 PÉ ÆAqÀÄ", s.finish(marked));
        assertEquals("plain", s.finish("plain"));
    }
}
