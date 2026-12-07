package com.org.pdfplatform.doc;

import com.org.pdfplatform.model.DocumentAnalysisModel;
import org.junit.jupiter.api.Test;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** V5.3.3.3 - Excel workbooks (.xlsx): the owner's sample Book1.xlsx was refused as "cannot be read here". Traceability: BooksRepo test, Dec 3 2026. */
class XlsxTextExtractorTest {

    private static final String NS = "xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\" xmlns:r=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships\"";

    private static byte[] xlsx(String shared, String... sheets) throws IOException {
        ByteArrayOutputStream bo = new ByteArrayOutputStream();
        try (ZipOutputStream z = new ZipOutputStream(bo)) {
            StringBuilder wb = new StringBuilder("<workbook " + NS + "><sheets>");
            StringBuilder rels = new StringBuilder("<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\">");
            for (int i = 0; i < sheets.length; i++) {
                wb.append("<sheet name=\"Tab").append(i + 1).append("\" sheetId=\"").append(i + 1).append("\" r:id=\"rId").append(i + 1).append("\"/>");
                rels.append("<Relationship Id=\"rId").append(i + 1).append("\" Target=\"worksheets/sheet").append(i + 1).append(".xml\"/>");
                put(z, "xl/worksheets/sheet" + (i + 1) + ".xml", "<worksheet " + NS + "><sheetData>" + sheets[i] + "</sheetData></worksheet>");
            }
            put(z, "xl/workbook.xml", wb.append("</sheets></workbook>").toString());
            put(z, "xl/_rels/workbook.xml.rels", rels.append("</Relationships>").toString());
            if (shared != null) {
                put(z, "xl/sharedStrings.xml", "<sst " + NS + ">" + shared + "</sst>");
            }
        }
        return bo.toByteArray();
    }

    private static void put(ZipOutputStream z, String name, String xml) throws IOException {
        z.putNextEntry(new ZipEntry(name));
        z.write(xml.getBytes(StandardCharsets.UTF_8));
        z.closeEntry();
    }

    @Test
    void anExcelWorkbookIsRecognisedAndRead() throws IOException {
        byte[] b;
        try (InputStream in = getClass().getResourceAsStream("/docs/Book1.xlsx")) {
            b = in.readAllBytes();
        }
        assertEquals(DocumentFormat.XLSX, DocumentFormat.detect(b, "renamed.pdf.bin"));
        String t = XlsxTextExtractor.extract(b);
        assertTrue(t.startsWith("Good, that confirms V5.3.2 is up on 8089 in Edge."), t);
        assertTrue(t.contains("Open https://translate.google.com in Edge on that PC."), "rich text runs are joined into one cell");
        assertFalse(t.contains("Sheet1"), "the empty Sheet2 / Sheet3 do not make the name of Sheet1 be read aloud");
        DocumentAnalysisModel a = TextDocumentReader.read(b, "Book1.xlsx", DocumentFormat.XLSX, 500, 250_000);
        assertTrue(a.readablePages() >= 1);
        assertEquals("en", a.detectedLanguage());
    }

    @Test
    void rowsBecomeLinesCellsArePausedSheetsArePages() throws IOException {
        String shared = "<si><t>Name</t></si><si><t>Marks</t></si><si><t>ರಮೇಶ</t></si>";
        String s1 = "<row r=\"1\"><c r=\"A1\" t=\"s\"><v>0</v></c><c r=\"B1\" t=\"s\"><v>1</v></c></row>"
                + "<row r=\"2\"><c r=\"A2\" t=\"s\"><v>2</v></c><c r=\"B2\"><v>87.5</v></c><c r=\"C2\" t=\"e\"><v>#DIV/0!</v></c></row>"
                + "<row r=\"3\"><c r=\"A3\"/></row>";
        String s2 = "<row r=\"1\"><c r=\"A1\" t=\"inlineStr\"><is><t>Total</t></is></c><c r=\"B1\"><f>SUM(A1)</f><v>0.30000000000000004</v></c><c r=\"C1\" t=\"b\"><v>1</v></c></row>";
        String t = XlsxTextExtractor.extract(xlsx(shared, s1, s2));
        assertEquals("Tab1\nName , Marks\nರಮೇಶ , 87.5\n\fTab2\nTotal , 0.3 , TRUE\n", t);
    }

    @Test
    void theOldExcelFileIsNamedAsExcel() {
        byte[] ole = {(byte) 0xD0, (byte) 0xCF, 0x11, (byte) 0xE0, (byte) 0xA1, (byte) 0xB1, 0x1A, (byte) 0xE1};
        assertEquals(DocumentFormat.DOC_LEGACY, DocumentFormat.detect(ole, "marks.xls"));
    }
}
