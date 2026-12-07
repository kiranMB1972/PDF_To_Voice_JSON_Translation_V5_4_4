package com.org.pdfplatform.pageimage;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Path;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

/** V4.4.4.4.2 - the uploaded PDFs kept for the "page as in the PDF" view: newest few only, safe names only, emptied on clear. */
class PdfPageStoreTest {

    @Test
    void keepsTheNewestFilesOnly(@TempDir Path dir) throws Exception {
        PdfPageStore s = new PdfPageStore(dir, 2);
        for (int i = 1; i <= 3; i++) {
            s.put("doc-0000000" + i, ("%PDF-" + i).getBytes());
            Thread.sleep(30);
        }
        assertNull(s.get("doc-00000001"));
        assertArrayEquals("%PDF-3".getBytes(), s.get("doc-00000003"));
        assertNull(s.get("../../etc/passwd"));
        assertEquals(2, s.clear());
        assertNull(s.get("doc-00000003"));
    }
}
