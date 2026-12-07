package com.org.pdfplatform.pageimage;

import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.rendering.ImageType;
import org.apache.pdfbox.rendering.PDFRenderer;
import org.springframework.beans.factory.DisposableBean;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.nio.file.Path;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.TimeUnit;

/**
 * V4.4.4.4.2 - GET /api/v1/documents/{id}/pages/{page}/image?w=900 : the page as a colour picture, exactly as it is in the uploaded PDF
 * (nothing is converted: English or any language, screenshots, pictures with text, old-font pages). Used by the "Original" panel in Mode Auto.
 * 404 when the document is not a PDF or is no longer kept - the page then shows the text view as before.
 */
@RestController
public class PageImageController implements DisposableBean {

    private final PdfPageStore store;
    private final Map<String, byte[]> recent = new LinkedHashMap<>(64, 0.75f, true) {
        @Override
        protected boolean removeEldestEntry(Map.Entry<String, byte[]> e) {
            return size() > 40;                                     // the last 40 page pictures stay in memory: going back is instant
        }
    };

    public PageImageController(@Value("${app.page-image-dir:./language-models/page-images}") String dir,
                               @Value("${app.page-image-keep:4}") int keep) {
        this.store = new PdfPageStore(Path.of(dir), keep);
        this.store.clear();                                         // fresh start every time
    }

    public PdfPageStore store() {
        return store;
    }

    @GetMapping("/api/v1/documents/{id}/pages/{page}/image")
    public ResponseEntity<byte[]> image(@PathVariable String id, @PathVariable int page, @RequestParam(name = "w", defaultValue = "900") int width) {
        int w = Math.max(300, Math.min(1800, width));
        String key = id + "/" + page + "/" + w;
        byte[] png;
        synchronized (recent) {
            png = recent.get(key);
        }
        if (png == null) {
            byte[] pdf = store.get(id);
            if (pdf == null) {
                return ResponseEntity.notFound().build();
            }
            try (PDDocument doc = Loader.loadPDF(pdf)) {
                if (page < 1 || page > doc.getNumberOfPages()) {
                    return ResponseEntity.notFound().build();
                }
                PDRectangle box = doc.getPage(page - 1).getCropBox();
                float dpi = Math.max(40f, Math.min(220f, w * 72f / Math.max(1f, box.getWidth())));
                BufferedImage img = new PDFRenderer(doc).renderImageWithDPI(page - 1, dpi, ImageType.RGB);
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                ImageIO.write(img, "png", out);
                png = out.toByteArray();
            } catch (Exception e) {
                return ResponseEntity.notFound().build();
            }
            synchronized (recent) {
                recent.put(key, png);
            }
        }
        return ResponseEntity.ok().contentType(MediaType.IMAGE_PNG).cacheControl(CacheControl.maxAge(1, TimeUnit.HOURS).cachePrivate()).body(png);
    }

    @Override
    public void destroy() {
        store.clear();                                              // nothing of the uploaded books stays on the PC after the application stops
    }
}
