package com.org.pdfplatform.lang;

import com.org.pdfplatform.doc.ImageToPdf;
import org.junit.jupiter.api.Test;

import javax.imageio.ImageIO;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;

import static org.junit.jupiter.api.Assertions.*;

/** V5.3.3: a PNG / JPEG chosen by the user is read by picture directly - it was opened as a PDF ("Missing root object specification in trailer"). */
class PictureUploadOcrTest {

    private static byte[] image(String fmt, int type) throws Exception {
        BufferedImage im = new BufferedImage(300, 120, type);
        Graphics2D g = im.createGraphics();
        if (type == BufferedImage.TYPE_INT_RGB) { g.setColor(Color.WHITE); g.fillRect(0, 0, 300, 120); }
        g.setColor(Color.BLACK); g.drawString("Hello picture", 20, 60); g.dispose();
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        ImageIO.write(im, fmt, o);
        return o.toByteArray();
    }

    @Test
    void pngAndJpegAreReadAsPicturesNotAsPdf() throws Exception {
        PdfBoxPageImages images = new PdfBoxPageImages();
        for (byte[] pic : new byte[][]{image("png", BufferedImage.TYPE_INT_RGB), image("jpg", BufferedImage.TYPE_INT_RGB), image("gif", BufferedImage.TYPE_INT_RGB), image("bmp", BufferedImage.TYPE_INT_RGB)}) {
            assertTrue(ImageToPdf.isImage(pic));
            byte[] png = images.png(pic, 0, 200);
            BufferedImage back = ImageIO.read(new ByteArrayInputStream(png));
            assertEquals(300, back.getWidth());
            assertEquals(120, back.getHeight());
        }
    }

    @Test
    void aTransparentPngIsPutOnWhiteNotBlack() throws Exception {
        byte[] out = new PdfBoxPageImages().png(image("png", BufferedImage.TYPE_INT_ARGB), 0, 200);
        BufferedImage back = ImageIO.read(new ByteArrayInputStream(out));
        assertEquals(0xFFFFFF, back.getRGB(2, 2) & 0xFFFFFF);
    }

    @Test
    void aPictureHasOnlyPageOne() throws Exception {
        assertThrows(IOException.class, () -> new PdfBoxPageImages().png(image("png", BufferedImage.TYPE_INT_RGB), 1, 200));
    }

    @Test
    void theOneHeaderCheckKnowsTiffToo() {
        byte[] tiff = {'I', 'I', 0x2A, 0, 8, 0, 0, 0, 0, 0, 0, 0};
        assertTrue(ImageToPdf.isImage(tiff));
        assertFalse(ImageToPdf.isImage(new byte[]{'%', 'P', 'D', 'F', '-', '1', '.', '4', 0, 0, 0, 0}));
    }
}
