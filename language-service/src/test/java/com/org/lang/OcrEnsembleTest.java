package com.org.lang;

import com.org.lang.ocr.ImageVariants;
import com.org.lang.ocr.OcrEnsemble;
import org.junit.jupiter.api.Test;

import javax.imageio.ImageIO;
import java.awt.Color;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.util.Set;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;

/** The multi-view reading logic with a fake reader (no Tesseract needed): fast path, winner by dictionary, switch-off, no repeated lines. */
class OcrEnsembleTest {

    static final Set<String> WORDS = Set.of("twinkle", "little", "star", "how", "i", "wonder", "what", "you", "are", "up", "above", "the", "world", "so", "high");

    static double hit(String t) {
        int n = 0, k = 0;
        for (String w : t.toLowerCase().split("[^a-z]+")) { if (w.isEmpty()) continue; n++; if (WORDS.contains(w)) k++; }
        return n == 0 ? 0 : (double) k / n;
    }

    static byte[] picture() throws Exception {
        BufferedImage im = new BufferedImage(300, 200, BufferedImage.TYPE_INT_RGB);
        var g = im.createGraphics();
        g.setColor(new Color(120, 200, 90)); g.fillRect(0, 0, 300, 200);
        g.setColor(new Color(200, 30, 60)); g.fillRect(40, 60, 200, 40);
        g.dispose();
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        ImageIO.write(im, "png", o);
        return o.toByteArray();
    }

    @Test
    void cleanFirstReadingStopsAtOnceAndIsNotBoosted() throws Exception {
        AtomicInteger calls = new AtomicInteger();
        var e = new OcrEnsemble((png, psm) -> { calls.incrementAndGet(); return "Twinkle twinkle little star\nHow I wonder what you are"; }, OcrEnsembleTest::hit, 6);
        var o = e.run(picture(), 3, true);
        assertEquals(1, calls.get());
        assertFalse(o.boosted());
    }

    @Test
    void dictionaryPicksTheBestViewWhenThePlainReadingIsNoise() throws Exception {
        AtomicInteger calls = new AtomicInteger();
        var e = new OcrEnsemble((png, psm) -> calls.incrementAndGet() >= 4 ? "Up above the world so high" : "Taunkteiakieitte sa ?& ?", OcrEnsembleTest::hit, 6);
        var o = e.run(picture(), 3, true);
        assertTrue(o.boosted());
        assertEquals("Up above the world so high", o.text());
        assertTrue(o.score() >= 0.9);
        assertTrue(calls.get() <= 5, "stops as soon as a reading is real language");
    }

    @Test
    void boostOffReadsOnlyOnce() throws Exception {
        AtomicInteger calls = new AtomicInteger();
        var e = new OcrEnsemble((png, psm) -> { calls.incrementAndGet(); return "xq zv"; }, OcrEnsembleTest::hit, 6);
        var o = e.run(picture(), 3, false);
        assertEquals(1, calls.get());
        assertEquals("xq zv", o.text());
    }

    @Test
    void givenFirstReadingIsNotReadTwice() throws Exception {
        AtomicInteger calls = new AtomicInteger();
        var e = new OcrEnsemble((png, psm) -> { calls.incrementAndGet(); return "x"; }, OcrEnsembleTest::hit, 6);
        e.run(picture(), 3, true, "How I wonder what you are twinkle little star");
        assertEquals(0, calls.get());
    }

    @Test
    void readerFailuresAreSurvivedAndNoDictionaryStillWorks() throws Exception {
        var e = new OcrEnsemble((png, psm) -> { throw new IllegalStateException("boom"); }, t -> Double.NaN, 6);
        var o = e.run(picture(), 3, true);
        assertEquals("", o.text());
    }

    @Test
    void viewsAreRealPicturesAndAtMostTheAskedNumber() throws Exception {
        var v = ImageVariants.make(picture(), 3);
        assertEquals(3, v.size());
        for (var x : v) assertTrue(ImageIO.read(new java.io.ByteArrayInputStream(x.png())) != null);
        assertTrue(ImageVariants.make(new byte[]{1, 2, 3}, 5).isEmpty());
    }
}
