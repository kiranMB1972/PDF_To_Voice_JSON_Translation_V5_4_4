package com.org.pdfplatform.lang;

import java.io.IOException;

/** Turns one page of a PDF into a PNG picture (for OCR). Kept as an interface so the OCR logic can be tested without a PDF library. */
@FunctionalInterface
public interface PageImages {
    /** @param pageIndex 0-based */
    byte[] png(byte[] pdf, int pageIndex, int dpi) throws IOException;
}
