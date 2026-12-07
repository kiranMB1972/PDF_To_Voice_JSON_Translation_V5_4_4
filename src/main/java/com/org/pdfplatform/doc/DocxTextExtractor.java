package com.org.pdfplatform.doc;

import javax.xml.stream.XMLInputFactory;
import javax.xml.stream.XMLStreamConstants;
import javax.xml.stream.XMLStreamException;
import javax.xml.stream.XMLStreamReader;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * Plain text out of a Word (.docx) file: a .docx is a zip; the words are in word/document.xml. Paragraphs become lines, a page break (or Word's own
 * "last rendered page break") becomes a form feed, table cells are separated by tabs, text boxes are read once (not twice), deleted text (tracked changes) is left out.
 * No library: the JDK's zip and StAX parser only (external entities and DTDs are switched off). Pure Java.
 */
public final class DocxTextExtractor {

    private DocxTextExtractor() { }

    private static final String W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
    private static final long MAX_XML_BYTES = 200L * 1024 * 1024;            // protection against a zip bomb

    public static String extract(byte[] docx) throws IOException {
        byte[] xml = null;
        try (ZipInputStream z = new ZipInputStream(new ByteArrayInputStream(docx))) {
            ZipEntry e;
            while ((e = z.getNextEntry()) != null) {
                if ("word/document.xml".equals(e.getName())) {
                    xml = readLimited(z);
                    break;
                }
            }
        }
        if (xml == null) {
            throw new IOException("word/document.xml is missing");
        }
        try {
            return parse(xml);
        } catch (XMLStreamException e) {
            throw new IOException("The Word document could not be read: " + e.getMessage(), e);
        }
    }

    private static byte[] readLimited(InputStream in) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[16384];
        long total = 0;
        int r;
        while ((r = in.read(buf)) > 0) {
            total += r;
            if (total > MAX_XML_BYTES) {
                throw new IOException("The document is too large to read");
            }
            out.write(buf, 0, r);
        }
        return out.toByteArray();
    }

    private static String parse(byte[] xml) throws XMLStreamException {
        XMLInputFactory f = XMLInputFactory.newInstance();
        f.setProperty(XMLInputFactory.SUPPORT_DTD, false);
        f.setProperty(XMLInputFactory.IS_SUPPORTING_EXTERNAL_ENTITIES, false);
        f.setProperty(XMLInputFactory.IS_NAMESPACE_AWARE, true);
        XMLStreamReader r = f.createXMLStreamReader(new ByteArrayInputStream(xml));
        StringBuilder out = new StringBuilder();
        Deque<StringBuilder> paras = new ArrayDeque<>();           // a text box holds paragraphs INSIDE a paragraph: each gets its own buffer
        StringBuilder root = new StringBuilder();
        int fallback = 0;                    // inside mc:Fallback (a duplicate of the text box above it)
        int delText = 0;
        boolean inText = false, pageBreakAfter = false, firstCellInRow = true;
        try {
            while (r.hasNext()) {
                int ev = r.next();
                if (ev == XMLStreamConstants.START_ELEMENT) {
                    String ln = r.getLocalName(), ns = r.getNamespaceURI();
                    if ("Fallback".equals(ln)) {
                        fallback++;
                    } else if (fallback == 0 && W.equals(ns)) {
                        switch (ln) {
                            case "p" -> paras.push(new StringBuilder());
                            case "t" -> inText = true;
                            case "delText" -> delText++;
                            case "tab" -> (paras.isEmpty() ? root : paras.peek()).append('\t');
                            case "br", "cr" -> {
                                String type = r.getAttributeValue(W, "type");
                                if ("page".equals(type)) {
                                    pageBreakAfter = true;
                                } else {
                                    (paras.isEmpty() ? root : paras.peek()).append('\n');
                                }
                            }
                            case "lastRenderedPageBreak" -> pageBreakAfter = true;
                            case "noBreakHyphen" -> (paras.isEmpty() ? root : paras.peek()).append('\u2011');
                            case "tr" -> firstCellInRow = true;
                            case "tc" -> {
                                if (!firstCellInRow) {
                                    (paras.isEmpty() ? root : paras.peek()).append('\t');
                                }
                                firstCellInRow = false;
                            }
                            default -> { /* formatting and structure: ignored */ }
                        }
                    }
                } else if (ev == XMLStreamConstants.CHARACTERS) {
                    if (inText && fallback == 0 && delText == 0) {
                        (paras.isEmpty() ? root : paras.peek()).append(r.getText());
                    }
                } else if (ev == XMLStreamConstants.END_ELEMENT) {
                    String ln = r.getLocalName(), ns = r.getNamespaceURI();
                    if ("Fallback".equals(ln)) {
                        fallback = Math.max(0, fallback - 1);
                    } else if (fallback == 0 && W.equals(ns)) {
                        if ("t".equals(ln)) {
                            inText = false;
                        } else if ("delText".equals(ln)) {
                            delText = Math.max(0, delText - 1);
                        } else if ("p".equals(ln)) {
                            StringBuilder done = paras.isEmpty() ? root : paras.pop();
                            String line = done.toString().replace("\u00A0", " ").stripTrailing();
                            if (!line.isBlank()) {
                                out.append(line).append('\n');
                            } else if (out.length() > 0 && out.charAt(out.length() - 1) != '\n') {
                                out.append('\n');
                            }
                            if (pageBreakAfter) {
                                out.append('\f');
                                pageBreakAfter = false;
                            }
                        }
                    }
                }
            }
        } finally {
            r.close();
        }
        return out.toString().replaceAll("\\n{3,}", "\n\n").strip();
    }
}
