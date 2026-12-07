package com.org.pdfplatform.intake;

import org.junit.jupiter.api.Test;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class IntakeAdvisorTest {

    private final IntakeAdvisor a = new IntakeAdvisor();

    @Test
    void aPictureWithAnOcrButtonLeadsToThatButton() {
        Map<String, Object> m = a.advise("ExcelSheet.PNG", true, false, 0);
        assertEquals("PICTURE", m.get("kind"));
        assertEquals(IntakeAdvisor.OCR_PAGE, m.get("action"));
        assertEquals("ocrPageBtn", m.get("target"));
        assertTrue(String.valueOf(m.get("message")).startsWith("This is a picture"));
    }

    @Test
    void scannedPagesLeadToReadAllAndTextLeadsToPlay() {
        assertEquals(IntakeAdvisor.OCR_ALL, a.advise("book.pdf", false, true, 0).get("action"));
        assertEquals(IntakeAdvisor.PLAY, a.advise("book.pdf", false, false, 4).get("action"));
        assertEquals("playBtn", a.advise("a.docx", false, false, 1).get("target"));
    }

    @Test
    void nothingToReadSaysSoAndEveryPictureTypeIsAPicture() {
        assertEquals(IntakeAdvisor.NONE, a.advise("x.pdf", false, false, 0).get("action"));
        for (String n : new String[]{"a.png", "b.JPG", "c.jpeg", "d.gif", "e.bmp", "f.tif", "g.TIFF"}) assertEquals("PICTURE", IntakeAdvisor.kindOf(n), n);
        assertEquals("UNKNOWN", IntakeAdvisor.kindOf(null));
    }
}
