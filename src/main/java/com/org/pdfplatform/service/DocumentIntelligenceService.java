package com.org.pdfplatform.service;

import com.org.pdfplatform.doc.DocumentFormat;
import com.org.pdfplatform.doc.TextDocumentReader;
import com.org.pdfplatform.exception.ErrorCodeModel;
import com.org.pdfplatform.exception.InvalidPdfException;
import com.org.pdfplatform.model.DocumentAnalysisModel;
import com.org.pdfplatform.pdf.PdfReaderModel;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

@Service
public class DocumentIntelligenceService {

    private final PdfReaderModel reader;
    private final int maxPages;
    private final int maxChars;

    public DocumentIntelligenceService(PdfReaderModel reader, @Value("${pdf-voice.max-pages:1000}") int maxPages,
                                       @Value("${pdf-voice.max-chars:2000000}") int maxChars) {
        this.reader = reader;
        this.maxPages = maxPages;
        this.maxChars = maxChars;
    }

    /**
     * V4.4.4.4.1: only the first pages of a PDF (for the RabbitMQ page-load job: the page shows them at once, the whole document follows).
     * Word / RTF / TXT files are read whole (they are quick) - the caller sees pages().size() == totalPages().
     */
    public DocumentAnalysisModel analyzeFirst(byte[] bytes, String fileName, int firstPages) {
        if (com.org.pdfplatform.doc.ImageToPdf.isImage(bytes)) {
            return analyze(bytes, fileName);
        }
        String name = fileName == null || fileName.isBlank() ? "document.pdf" : fileName;
        if (bytes != null && bytes.length > 0 && DocumentFormat.detect(bytes, name) == DocumentFormat.PDF) {
            return reader.read(bytes, name, maxPages, maxChars, firstPages);
        }
        return analyze(bytes, fileName);
    }

    public DocumentAnalysisModel analyze(byte[] bytes, String fileName) {
        if (bytes == null || bytes.length == 0) {
            throw new InvalidPdfException(ErrorCodeModel.EMPTY_FILE, "The file is empty", "Choose a file that has content (PDF, Word .docx, RTF or TXT).");
        }
        String name = fileName == null || fileName.isBlank() ? "document.pdf" : fileName;
        if (com.org.pdfplatform.doc.ImageToPdf.isImage(bytes)) {
            // V4.4.4.4.4: a picture (PNG / JPEG / GIF / BMP - a photographed rhyme or book page) becomes a one-page PDF; from here the usual picture-page flow reads it (OCR button)
            byte[] pdf;
            try {
                pdf = com.org.pdfplatform.doc.ImageToPdf.toPdf(bytes);
            } catch (IllegalArgumentException e) {
                throw new InvalidPdfException(ErrorCodeModel.UNSUPPORTED_MEDIA, "This picture cannot be read", "Choose a PNG or JPEG picture, or a PDF.");
            }
            String pdfName = name.replaceFirst("(?i)\\.(png|jpe?g|gif|bmp|tiff?)$", "") + ".pdf";
            return keepForPictures(reader.read(pdf, pdfName, maxPages, maxChars), pdf);
        }
        // V4.4.4: PDF, Word (.docx), RTF and TXT all end in the same analysis (pages, readable text, detected language) - so translation, voice and the background jobs need no change
        DocumentFormat format = DocumentFormat.detect(bytes, name);
        return switch (format) {
            case PDF -> keepForPictures(reader.read(bytes, name, maxPages, maxChars), bytes);
            case DOCX, RTF, TXT, XLSX -> TextDocumentReader.read(bytes, name, format, maxPages, maxChars);     // V5.3.3.3: + XLSX
            case DOC_LEGACY -> throw name != null && name.toLowerCase(java.util.Locale.ROOT).endsWith(".xls")
                    ? new InvalidPdfException(ErrorCodeModel.UNSUPPORTED_MEDIA, "This is an old Excel 97-2003 (.xls) file",               // V5.3.3.3: the old Excel has the same first bytes as the old Word
                            "Open it in Excel and use File > Save As > Excel Workbook (.xlsx) - or Save as PDF - then choose the new file.")
                    : new InvalidPdfException(ErrorCodeModel.UNSUPPORTED_MEDIA, "This is an old Word 97-2003 (.doc) file",
                    "Open it in Word and use File > Save As > Word Document (.docx) - or Save as PDF - then choose the new file.");
            case UNSUPPORTED -> throw new InvalidPdfException(ErrorCodeModel.UNSUPPORTED_MEDIA, "This kind of file cannot be read here",
                    "Choose a PDF, a Word (.docx), an Excel (.xlsx), an RTF or a TXT file, or a picture.");
        };
    }

    /* V4.4.4.4.2: the uploaded PDF is kept (hard drive, newest few only) so the Original panel can show every page exactly as it is in the PDF.
       Optional: when the picture service is missing (plain unit tests) nothing changes. */
    private com.org.pdfplatform.pageimage.PageImageController pictures;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    public void setPictures(com.org.pdfplatform.pageimage.PageImageController pictures) {
        this.pictures = pictures;
    }

    private DocumentAnalysisModel keepForPictures(DocumentAnalysisModel doc, byte[] pdf) {
        if (pictures != null && doc != null) {
            pictures.store().put(doc.documentId(), pdf);
        }
        return doc;
    }
}
