package com.org.lang;

import com.org.lang.ocr.ImageVariants;
import com.org.lang.ocr.OcrEnsemble;
import org.junit.jupiter.api.Test;

import javax.imageio.ImageIO;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

/** V5.3.1 / V5.3.2: spreadsheet, table and framed notice-board pictures. No Tesseract needed: the reader is a stand-in. */
class OcrGridViewsTest {

    private static byte[] png(BufferedImage im) throws Exception { ByteArrayOutputStream o = new ByteArrayOutputStream(); ImageIO.write(im, "png", o); return o.toByteArray(); }

    private static BufferedImage grid(boolean withLines) {
        BufferedImage im = new BufferedImage(600, 300, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = im.createGraphics();
        g.setColor(Color.WHITE); g.fillRect(0, 0, 600, 300);
        if (withLines) {
            g.setColor(new Color(90, 90, 90));
            for (int r = 0; r <= 5; r++) g.fillRect(20, 20 + r * 50, 480, 2);
            for (int c = 0; c <= 4; c++) g.fillRect(20 + c * 120, 20, 2, 250);
        }
        g.setColor(Color.BLACK);
        for (int r = 0; r < 5; r++) for (int c = 0; c < 4; c++) g.drawString("Word" + r + c, 35 + c * 120, 50 + r * 50);
        g.dispose();
        return im;
    }

    @Test
    void aTableWithRulingLinesIsRecognisedAndAPlainPageIsNot() throws Exception {
        assertTrue(ImageVariants.isGrid(png(grid(true))));
        assertFalse(ImageVariants.isGrid(png(grid(false))));
    }

    @Test
    void theGridRemovedViewHasNoLongStraightLinesLeft() throws Exception {
        List<ImageVariants.View> views = ImageVariants.layout(png(grid(true)));
        assertTrue(views.stream().anyMatch(v -> v.name().equals("grid-removed")));
        assertTrue(views.stream().anyMatch(v -> v.name().equals("frame-trimmed")));
        BufferedImage v = ImageIO.read(new java.io.ByteArrayInputStream(views.stream().filter(x -> x.name().equals("grid-removed")).findFirst().get().png()));
        int longest = 0;
        for (int y = 0; y < v.getHeight(); y++) { int run = 0; for (int x = 0; x < v.getWidth(); x++) { if ((v.getRaster().getSample(x, y, 0)) < 128) { run++; longest = Math.max(longest, run); } else run = 0; } }
        assertTrue(longest < v.getWidth() / 12, "a ruling line of " + longest + " px is left");
    }

    @Test
    void aCleanTableIsReadRowByRowFromTheGridRemovedView() throws Exception {
        List<String> seen = new ArrayList<>();
        OcrEnsemble e = new OcrEnsemble((img, psm) -> { seen.add("psm" + psm); return psm == 6 ? "Name Class\nAnitha Seven\nRamesh Eight Seventy" : "Name\nAnitha\nRamesh\nClass\nSeven"; }, t -> 1.0, 6);
        OcrEnsemble.Outcome o = e.run(png(grid(true)), 3, true, "Name\nAnitha\nRamesh\nClass\nSeven\nEight\nSeventy");
        assertEquals("grid-removed", o.view());
        assertEquals(6, o.psm());
        assertTrue(o.text().startsWith("Name Class"));
    }

    @Test
    void anOrdinaryCleanPageStaysOnTheFastPath() throws Exception {
        List<String> seen = new ArrayList<>();
        OcrEnsemble e = new OcrEnsemble((img, psm) -> { seen.add("x"); return "never"; }, t -> 1.0, 6);
        OcrEnsemble.Outcome o = e.run(png(grid(false)), 3, true, "A clean sentence of ordinary words.");
        assertEquals("original", o.view());
        assertTrue(seen.isEmpty());
    }

    @Test
    void strayCellBordersAreNotWords() {
        assertEquals("Name Class\nAnitha Seven", OcrEnsemble.noBars("| Name | Class |\n| Anitha Seven"));
    }
}
