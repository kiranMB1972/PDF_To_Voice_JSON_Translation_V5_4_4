package com.org.pdfplatform.lang;

import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.rendering.ImageType;
import org.apache.pdfbox.rendering.PDFRenderer;
import org.springframework.stereotype.Component;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;

/** PDFBox 3 page renderer: a grey-scale PNG at the asked resolution (200 dpi is a good balance of accuracy and speed for Tesseract). */
@Component
public class PdfBoxPageImages implements PageImages {

    @Override
    public byte[] png(byte[] pdf, int pageIndex, int dpi) throws IOException {
        if (com.org.pdfplatform.doc.ImageToPdf.isImage(pdf)) {
            // V5.3.2: the page IS a picture the user chose (PNG / JPEG / GIF / BMP / TIFF) - read it as it is instead of opening it as a PDF ("Missing root object specification in trailer")
            if (pageIndex != 0) throw new IOException("A picture has one page; page " + (pageIndex + 1) + " does not exist");
            return com.org.pdfplatform.doc.ImageToPdf.pictureAsPng(pdf);
        }
        try (PDDocument doc = Loader.loadPDF(pdf)) {
            if (pageIndex < 0 || pageIndex >= doc.getNumberOfPages()) throw new IOException("The PDF has " + doc.getNumberOfPages() + " pages; page " + (pageIndex + 1) + " does not exist");
            BufferedImage img = new PDFRenderer(doc).renderImageWithDPI(pageIndex, Math.max(72, Math.min(400, dpi)), ImageType.GRAY);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            ImageIO.write(img, "png", out);
            return out.toByteArray();
        }
    }
}
