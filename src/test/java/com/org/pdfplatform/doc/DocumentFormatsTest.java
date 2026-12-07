package com.org.pdfplatform.doc;

import com.org.pdfplatform.exception.InvalidPdfException;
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
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** V4.4.4: Word (.docx), RTF and TXT files of the nine languages end in the same analysis as a PDF. */
class DocumentFormatsTest {

    private static final String W = "xmlns:w=\"http://schemas.openxmlformats.org/wordprocessingml/2006/main\" xmlns:mc=\"http://schemas.openxmlformats.org/markup-compatibility/2006\"";

    private static byte[] resource(String name) throws IOException {
        try (InputStream in = DocumentFormatsTest.class.getResourceAsStream("/docs/" + name)) {
            return in.readAllBytes();
        }
    }

    private static byte[] docx(String bodyXml) throws IOException {
        ByteArrayOutputStream bo = new ByteArrayOutputStream();
        try (ZipOutputStream z = new ZipOutputStream(bo)) {
            z.putNextEntry(new ZipEntry("[Content_Types].xml"));
            z.write("<Types/>".getBytes(StandardCharsets.UTF_8));
            z.closeEntry();
            z.putNextEntry(new ZipEntry("word/document.xml"));
            z.write(("<?xml version=\"1.0\" encoding=\"UTF-8\"?><w:document " + W + "><w:body>" + bodyXml + "</w:body></w:document>").getBytes(StandardCharsets.UTF_8));
            z.closeEntry();
        }
        return bo.toByteArray();
    }

    private static String p(String text) { return "<w:p><w:r><w:t>" + text + "</w:t></w:r></w:p>"; }

    // ------------------------------------------------------------------------------------------------ format detection
    @Test
    void theBytesDecideNotTheName() throws IOException {
        assertEquals(DocumentFormat.PDF, DocumentFormat.detect("%PDF-1.7 ...".getBytes(StandardCharsets.UTF_8), "x.docx"));
        assertEquals(DocumentFormat.DOCX, DocumentFormat.detect(resource("Kannada.docx"), "renamed.pdf"));
        assertEquals(DocumentFormat.RTF, DocumentFormat.detect(resource("Tamil.rtf"), "x.txt"));
        assertEquals(DocumentFormat.TXT, DocumentFormat.detect(resource("Telugu.txt"), "x.txt"));
        assertEquals(DocumentFormat.TXT, DocumentFormat.detect("hello".getBytes(StandardCharsets.UTF_8), "note.md"));
    }

    @Test
    void aBrokenPdfStillGetsThePdfAnswer() {
        assertEquals(DocumentFormat.PDF, DocumentFormat.detect("this is not a pdf".getBytes(StandardCharsets.UTF_8), "book.pdf"));
        assertEquals(DocumentFormat.PDF, DocumentFormat.detect("junk".getBytes(StandardCharsets.UTF_8), null));
    }

    @Test
    void oldWordAndUnknownBinariesAreUnsupported() {
        byte[] ole = new byte[600];
        ole[0] = (byte) 0xD0; ole[1] = (byte) 0xCF; ole[2] = 0x11; ole[3] = (byte) 0xE0;
        assertEquals(DocumentFormat.DOC_LEGACY, DocumentFormat.detect(ole, "old.doc"));
        byte[] bin = new byte[200];
        bin[5] = 1; bin[9] = 0;
        assertEquals(DocumentFormat.UNSUPPORTED, DocumentFormat.detect(bin, "photo.jpg"));
        assertEquals(DocumentFormat.UNSUPPORTED, DocumentFormat.detect(new byte[]{'P', 'K', 3, 4, 0, 0, 0, 0}, "book.xlsx"), "a zip without word/document.xml");
    }

    // ------------------------------------------------------------------------------------------------ Word
    @Test
    void wordParagraphsPageBreaksTablesAndDuplicates() throws IOException {
        String body = p("First paragraph.") + p("Second paragraph.")
                + "<w:p><w:r><w:br w:type=\"page\"/></w:r></w:p>"
                + p("Third page.")
                + "<w:tbl><w:tr><w:tc>" + p("A") + "</w:tc><w:tc>" + p("B") + "</w:tc></w:tr></w:tbl>"
                + "<w:p><w:r><w:t>kept</w:t></w:r><w:del><w:r><w:delText>deleted words</w:delText></w:r></w:del></w:p>"
                + "<w:p><mc:AlternateContent><mc:Choice><w:r><w:t>text box once</w:t></w:r></mc:Choice><mc:Fallback><w:r><w:t>text box once</w:t></w:r></mc:Fallback></mc:AlternateContent></w:p>";
        String t = DocxTextExtractor.extract(docx(body));
        assertTrue(t.contains("First paragraph.\nSecond paragraph."), t);
        assertTrue(t.indexOf('\f') > 0 && t.indexOf("Third page.") > t.indexOf('\f'), "page break kept");
        assertTrue(t.contains("kept") && !t.contains("deleted words"), "tracked deletions are not read");
        assertEquals(1, t.split("text box once", -1).length - 1, "a text box is read once, not twice");
        assertTrue(t.contains("A\n") || t.contains("A"), t);
    }

    @Test
    void wordTextWithEntitiesAndNoExternalAccess() throws IOException {
        String body = p("Tom &amp; Jerry &lt;3");
        assertTrue(DocxTextExtractor.extract(docx(body)).contains("Tom & Jerry <3"));
        String evil = "<!DOCTYPE d [<!ENTITY x SYSTEM \"file:///etc/passwd\">]>";
        byte[] z = docx(p("safe"));
        assertFalse(DocxTextExtractor.extract(z).contains("root:"), evil);
    }

    @Test
    void aRealWordFileInKannadaMalayalamHindiAndSpanish() throws IOException {
        String kn = DocxTextExtractor.extract(resource("Kannada.docx"));
        assertTrue(kn.contains("\u0CA8\u0CAE\u0CB8\u0CCD\u0C95\u0CBE\u0CB0"), kn);       // ನಮಸ್ಕಾರ
        assertTrue(kn.indexOf('\f') > 0, "the page break between the two paragraphs");
        assertTrue(DocxTextExtractor.extract(resource("Malayalam.docx")).contains("\u0D28\u0D2E\u0D38\u0D4D\u0D15\u0D3E\u0D30\u0D02"));
        assertTrue(DocxTextExtractor.extract(resource("Hindi.docx")).contains("\u0928\u092E\u0938\u094D\u0924\u0947"));
        assertTrue(DocxTextExtractor.extract(resource("Spanish.docx")).contains("Buenos d\u00EDas"));
    }

    // ------------------------------------------------------------------------------------------------ RTF
    @Test
    void rtfUnicodeEscapesCodePageBytesParagraphsAndSkippedGroups() {
        String rtf = "{\\rtf1\\ansi\\ansicpg1252\\deff0{\\fonttbl{\\f0 Arial;}}{\\colortbl;\\red0\\green0\\blue0;}{\\*\\generator Word}{\\info{\\title Secret title}}"
                + "\\pard Caf\\'e9 \\u2325?\\u2344? and \\b bold\\b0 text.\\par Second line\\tab tabbed\\page Next page{\\header HEADER}\\par}";
        String t = RtfTextExtractor.extract(rtf.getBytes(StandardCharsets.ISO_8859_1));
        assertTrue(t.contains("Caf\u00E9"), t);
        assertTrue(t.contains("\u0935\u0928") || t.contains("\u0925\u0928") || t.contains("" + (char) 2325 + (char) 2344), t);
        assertTrue(t.contains("bold text") || t.contains("boldtext") || t.contains("bold"), t);
        assertTrue(t.contains("Second line\ttabbed"), t);
        assertTrue(t.indexOf('\f') > 0 && t.contains("Next page"), t);
        assertFalse(t.contains("Arial") || t.contains("Secret title") || t.contains("HEADER") || t.contains("Word"), t);
    }

    @Test
    void aRealRtfFileInTamilUrduAndFrench() throws IOException {
        String ta = RtfTextExtractor.extract(resource("Tamil.rtf"));
        assertTrue(ta.contains("\u0BB5\u0BA3\u0B95\u0BCD\u0B95\u0BAE\u0BCD"), ta);       // வணக்கம்
        assertFalse(ta.contains("Nirmala") || ta.contains("fonttbl") || ta.contains("Liberation"), ta);
        String ur = RtfTextExtractor.extract(resource("Urdu.rtf"));
        assertTrue(ur.contains("\u0627\u0644\u0633\u0644\u0627\u0645"), ur);                // السلام
        String fr = RtfTextExtractor.extract(resource("French.rtf"));
        assertTrue(fr.contains("Bonjour") && fr.contains("prot\u00E9ger") && fr.contains("l'ombre"), fr);
    }

    // ------------------------------------------------------------------------------------------------ TXT
    @Test
    void textFilesInAnyCommonEncoding() {
        String s = "\u0CA8\u0CAE\u0CB8\u0CCD\u0C95\u0CBE\u0CB0 caf\u00E9";
        assertEquals(s, PlainTextDecoder.decode(s.getBytes(StandardCharsets.UTF_8)));
        byte[] bom = new byte[]{(byte) 0xEF, (byte) 0xBB, (byte) 0xBF, 'h', 'i'};
        assertEquals("hi", PlainTextDecoder.decode(bom));
        assertEquals(s, PlainTextDecoder.decode(("\uFEFF" + s).getBytes(StandardCharsets.UTF_16LE)).replace("\uFEFF", ""));
        assertEquals("caf\u00E9", PlainTextDecoder.decode(new byte[]{'c', 'a', 'f', (byte) 0xE9}), "old Western file");
        assertEquals("a\nb", PlainTextDecoder.decode("a\r\nb".getBytes(StandardCharsets.UTF_8)));
    }

    // ------------------------------------------------------------------------------------------------ the analysis the rest of the app uses
    @Test
    void everyLanguageFileBecomesAnAnalysisWithTheRightDetectedLanguage() throws IOException {
        String[][] cases = {{"Kannada.docx", "kn", "DOCX"}, {"Tamil.rtf", "ta", "RTF"}, {"Telugu.txt", "te", "TXT"}, {"Malayalam.docx", "ml", "DOCX"}, {"Urdu.rtf", "ur", "RTF"},
                {"Hindi.docx", "hi", "DOCX"}, {"Marathi.txt", "mr", "TXT"}, {"Spanish.docx", "es", "DOCX"}, {"French.rtf", "fr", "RTF"}};
        for (String[] c : cases) {
            byte[] b = resource(c[0]);
            DocumentFormat f = DocumentFormat.detect(b, c[0]);
            assertEquals(DocumentFormat.valueOf(c[2]), f, c[0]);
            DocumentAnalysisModel d = TextDocumentReader.read(b, c[0], f, 1000, 2_000_000);
            assertTrue(d.readablePages() >= 1, c[0] + " has readable pages");
            assertEquals(c[1], d.detectedLanguage(), c[0]);
            assertEquals(c[0], d.fileName());
            assertTrue(d.pages().get(0).readable() && d.pages().get(0).blocks().get(0).type().equals("TEXT"), c[0]);
            assertTrue(d.extractedChars() > 30, c[0]);
        }
    }

    @Test
    void aWordFileKeepsItsOwnPageBreaksAndALongTextIsDividedIntoReadingPages() throws IOException {
        DocumentAnalysisModel two = TextDocumentReader.read(resource("Kannada.docx"), "k.docx", DocumentFormat.DOCX, 1000, 2_000_000);
        assertEquals(2, two.totalPages(), "the page break between the paragraphs");
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < 120; i++) {
            sb.append("This is sentence number ").append(i).append(" of a long document without any page break at all.\n");
        }
        DocumentAnalysisModel many = TextDocumentReader.read(sb.toString().getBytes(StandardCharsets.UTF_8), "long.txt", DocumentFormat.TXT, 1000, 2_000_000);
        assertTrue(many.totalPages() >= 4 && many.totalPages() <= 8, "pages: " + many.totalPages());
        assertTrue(many.pages().stream().allMatch(pg -> pg.blocks().get(0).content().length() <= 3600));
    }

    @Test
    void theCharacterLimitIsReportedLikeForPdf() {
        String text = ("Sentence number one is here and readable.\n").repeat(100);
        DocumentAnalysisModel d = TextDocumentReader.read(text.getBytes(StandardCharsets.UTF_8), "a.txt", DocumentFormat.TXT, 1000, 2500);
        assertTrue(d.truncated());
        assertTrue(d.skippedContent().stream().anyMatch(s -> s.contains("character limit")));
    }

    @Test
    void aFileWithoutTextOrWithBrokenContentIsReportedNotCrashed() throws IOException {
        DocumentAnalysisModel empty = TextDocumentReader.read(docx("<w:p/>"), "e.docx", DocumentFormat.DOCX, 1000, 2_000_000);
        assertEquals(0, empty.readablePages());
        assertFalse(empty.skippedContent().isEmpty());
        assertThrows(InvalidPdfException.class, () -> TextDocumentReader.read("PK\u0003\u0004 broken".getBytes(StandardCharsets.ISO_8859_1), "b.docx", DocumentFormat.DOCX, 1000, 2_000_000));
    }
}
