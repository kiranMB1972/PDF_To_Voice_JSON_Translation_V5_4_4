package com.org.pdfplatform.doc;

import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.graphics.image.LosslessFactory;
import org.apache.pdfbox.pdmodel.graphics.image.PDImageXObject;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;

/**
 * V4.4.4.4.4 picture upload: a photo or scan (PNG, JPEG, GIF, BMP) of a rhyme / book page becomes a ONE-PAGE PDF whose only content is that picture.
 * From there everything that already exists applies unchanged: the page is tagged as a picture, "Read by picture (OCR)" reads it, then translation and voice.
 */
public final class ImageToPdf {

    private ImageToPdf() { }

    public static boolean isImage(byte[] b) {
        if (b == null || b.length < 12) return false;
        boolean png = (b[0] & 0xFF) == 0x89 && b[1] == 'P' && b[2] == 'N' && b[3] == 'G';
        boolean jpg = (b[0] & 0xFF) == 0xFF && (b[1] & 0xFF) == 0xD8 && (b[2] & 0xFF) == 0xFF;
        boolean gif = b[0] == 'G' && b[1] == 'I' && b[2] == 'F' && b[3] == '8';
        boolean bmp = b[0] == 'B' && b[1] == 'M';
        boolean tif = (b[0] == 'I' && b[1] == 'I' && b[2] == 0x2A && b[3] == 0) || (b[0] == 'M' && b[1] == 'M' && b[2] == 0 && b[3] == 0x2A);     // V5.3.2: TIFF (scanner output)
        return png || jpg || gif || bmp || tif;
    }

    /** @return the PDF bytes (A4 width 595 pt, height follows the picture, so nothing is cropped or stretched). */
    public static byte[] toPdf(byte[] image) {
        try {
            BufferedImage img = ImageIO.read(new ByteArrayInputStream(image));
            if (img == null) throw new IOException("The picture could not be decoded");
            if (img.getColorModel().hasAlpha()) {                      // V5.3.2: transparent PNG -> white background (else the page renders black)
                BufferedImage flat = new BufferedImage(img.getWidth(), img.getHeight(), BufferedImage.TYPE_INT_RGB);
                java.awt.Graphics2D g = flat.createGraphics();
                g.setColor(java.awt.Color.WHITE); g.fillRect(0, 0, flat.getWidth(), flat.getHeight()); g.drawImage(img, 0, 0, null); g.dispose();
                img = flat;
            }
            float w = 595f, h = Math.max(100f, Math.min(5000f, w * img.getHeight() / img.getWidth()));
            try (PDDocument doc = new PDDocument()) {
                PDPage page = new PDPage(new PDRectangle(w, h));
                doc.addPage(page);
                PDImageXObject x = LosslessFactory.createFromImage(doc, img);
                try (PDPageContentStream cs = new PDPageContentStream(doc, page)) {
                    cs.drawImage(x, 0, 0, w, h);
                }
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                doc.save(out);
                return out.toByteArray();
            }
        } catch (IOException e) {
            throw new IllegalArgumentException("This picture cannot be read: " + e.getMessage(), e);
        }
    }

    /** V5.3.2: the picture as a plain PNG for the OCR engine: transparency is put on white (a transparent PNG would turn black), colour is kept (the OCR views choose their own channels). */
    public static byte[] pictureAsPng(byte[] image) throws IOException {
        BufferedImage img = ImageIO.read(new ByteArrayInputStream(image));
        if (img == null) throw new IOException("The picture could not be decoded");
        BufferedImage flat = new BufferedImage(img.getWidth(), img.getHeight(), BufferedImage.TYPE_INT_RGB);
        java.awt.Graphics2D g = flat.createGraphics();
        g.setColor(java.awt.Color.WHITE);
        g.fillRect(0, 0, flat.getWidth(), flat.getHeight());
        g.drawImage(img, 0, 0, null);
        g.dispose();
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(flat, "png", out);
        return out.toByteArray();
    }
}
