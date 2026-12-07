package com.org.pdfplatform.doc;

import javax.xml.stream.XMLInputFactory;
import javax.xml.stream.XMLStreamConstants;
import javax.xml.stream.XMLStreamException;
import javax.xml.stream.XMLStreamReader;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * V5.3.3.3 - NEW. Plain text out of an Excel workbook (.xlsx) - the owner's sample Book1.xlsx was refused as "unsupported".
 * An .xlsx is a zip: the words are in xl/sharedStrings.xml, the cells in xl/worksheets/sheetN.xml, the sheet names and order in xl/workbook.xml.
 * Every sheet becomes its own reading page (form feed), headed by its name when the workbook has more than one sheet; every row becomes one line,
 * its filled cells joined by " , " so the voice pauses between cells. Empty rows and empty sheets are left out. Formulas are read as their last
 * calculated value. No library: the JDK's zip and StAX parser only (external entities and DTDs switched off), the same way as {@link DocxTextExtractor}.
 */
public final class XlsxTextExtractor {

    private XlsxTextExtractor() { }

    private static final long MAX_XML_BYTES = 200L * 1024 * 1024;            // protection against a zip bomb
    private static final int MAX_SHEETS = 200;

    public static String extract(byte[] xlsx) throws IOException {
        byte[] shared = null, workbook = null, rels = null;
        Map<String, byte[]> sheets = new TreeMap<>(XlsxTextExtractor::bySheetNumber);
        try (ZipInputStream z = new ZipInputStream(new ByteArrayInputStream(xlsx))) {
            ZipEntry e;
            while ((e = z.getNextEntry()) != null) {
                String n = e.getName();
                if ("xl/sharedStrings.xml".equals(n)) {
                    shared = readLimited(z);
                } else if ("xl/workbook.xml".equals(n)) {
                    workbook = readLimited(z);
                } else if ("xl/_rels/workbook.xml.rels".equals(n)) {
                    rels = readLimited(z);
                } else if (n.startsWith("xl/worksheets/") && n.endsWith(".xml") && n.indexOf('/', 14) < 0 && sheets.size() < MAX_SHEETS) {
                    sheets.put(n, readLimited(z));
                }
            }
        }
        if (sheets.isEmpty()) {
            throw new IOException("the workbook has no sheets");
        }
        try {
            List<String> strings = shared == null ? List.of() : sharedStrings(shared);
            List<String[]> order = workbook == null ? List.of() : sheetOrder(workbook, rels);       // {name, xl/worksheets/sheetN.xml}
            List<String[]> plan = new ArrayList<>();
            for (String[] o : order) {
                if (sheets.containsKey(o[1])) {
                    plan.add(o);
                }
            }
            if (plan.isEmpty()) {
                for (String path : sheets.keySet()) {
                    plan.add(new String[] {path.substring(path.lastIndexOf('/') + 1).replace(".xml", ""), path});
                }
            }
            List<String[]> filled = new ArrayList<>();                     // {name, text} of the sheets that hold something
            for (String[] p : plan) {
                String body = sheet(sheets.get(p[1]), strings);
                if (!body.isBlank()) {
                    filled.add(new String[] {p[0], body});
                }
            }
            StringBuilder out = new StringBuilder();
            for (String[] f : filled) {
                if (out.length() > 0) {
                    out.append('\f');
                }
                if (filled.size() > 1) {
                    out.append(f[0]).append('\n');                        // the sheet's name is read only when there is more than one sheet to tell apart
                }
                out.append(f[1]);
            }
            return out.toString();
        } catch (XMLStreamException e) {
            throw new IOException("the workbook XML is damaged: " + e.getMessage(), e);
        }
    }

    /* sheet2.xml after sheet1.xml, sheet10.xml after sheet9.xml */
    private static int bySheetNumber(String a, String b) {
        int na = number(a), nb = number(b);
        return na != nb ? Integer.compare(na, nb) : a.compareTo(b);
    }

    private static int number(String path) {
        String d = path.replaceAll("\\D", "");
        try {
            return d.isEmpty() ? Integer.MAX_VALUE : Integer.parseInt(d.length() > 9 ? d.substring(d.length() - 9) : d);
        } catch (NumberFormatException e) {
            return Integer.MAX_VALUE;
        }
    }

    static List<String> sharedStrings(byte[] xml) throws XMLStreamException {
        List<String> out = new ArrayList<>();
        XMLStreamReader r = reader(xml);
        StringBuilder cur = null;
        boolean inT = false, inPhonetic = false;
        while (r.hasNext()) {
            int ev = r.next();
            if (ev == XMLStreamConstants.START_ELEMENT) {
                String n = r.getLocalName();
                if ("si".equals(n)) {
                    cur = new StringBuilder();
                } else if ("rPh".equals(n)) {
                    inPhonetic = true;                                   // Japanese reading hints: not part of the cell text
                } else if ("t".equals(n) && !inPhonetic) {
                    inT = true;
                }
            } else if (ev == XMLStreamConstants.END_ELEMENT) {
                String n = r.getLocalName();
                if ("si".equals(n) && cur != null) {
                    out.add(cur.toString());
                    cur = null;
                } else if ("rPh".equals(n)) {
                    inPhonetic = false;
                } else if ("t".equals(n)) {
                    inT = false;
                }
            } else if ((ev == XMLStreamConstants.CHARACTERS || ev == XMLStreamConstants.CDATA) && inT && cur != null) {
                cur.append(r.getText());
            }
        }
        r.close();
        return out;
    }

    /* {sheet name, zip path} in the workbook's own tab order */
    static List<String[]> sheetOrder(byte[] workbook, byte[] rels) throws XMLStreamException {
        Map<String, String> target = new LinkedHashMap<>();
        if (rels != null) {
            XMLStreamReader r = reader(rels);
            while (r.hasNext()) {
                if (r.next() == XMLStreamConstants.START_ELEMENT && "Relationship".equals(r.getLocalName())) {
                    String id = r.getAttributeValue(null, "Id"), t = r.getAttributeValue(null, "Target");
                    if (id != null && t != null) {
                        t = t.startsWith("/") ? t.substring(1) : "xl/" + t;
                        target.put(id, t.replace("xl/./", "xl/"));
                    }
                }
            }
            r.close();
        }
        List<String[]> out = new ArrayList<>();
        XMLStreamReader r = reader(workbook);
        int i = 0;
        while (r.hasNext()) {
            if (r.next() == XMLStreamConstants.START_ELEMENT && "sheet".equals(r.getLocalName())) {
                i++;
                String name = r.getAttributeValue(null, "name"), rid = null, state = r.getAttributeValue(null, "state");
                for (int a = 0; a < r.getAttributeCount(); a++) {
                    if ("id".equals(r.getAttributeLocalName(a))) {
                        rid = r.getAttributeValue(a);
                    }
                }
                if ("hidden".equals(state) || "veryHidden".equals(state)) {
                    continue;                                            // a hidden sheet is not part of what the person sees
                }
                String path = rid != null && target.containsKey(rid) ? target.get(rid) : "xl/worksheets/sheet" + i + ".xml";
                out.add(new String[] {name == null ? "Sheet " + i : name, path});
            }
        }
        r.close();
        return out;
    }

    static String sheet(byte[] xml, List<String> strings) throws XMLStreamException {
        XMLStreamReader r = reader(xml);
        StringBuilder out = new StringBuilder();
        List<String> row = null;
        String type = null;
        StringBuilder val = null;
        boolean inV = false, inIs = false;
        while (r.hasNext()) {
            int ev = r.next();
            if (ev == XMLStreamConstants.START_ELEMENT) {
                String n = r.getLocalName();
                switch (n) {
                    case "row" -> row = new ArrayList<>();
                    case "c" -> { type = r.getAttributeValue(null, "t"); val = new StringBuilder(); }
                    case "v" -> inV = true;
                    case "is" -> inIs = true;
                    case "t" -> { if (inIs) { inV = true; } }
                    default -> { }
                }
            } else if (ev == XMLStreamConstants.END_ELEMENT) {
                String n = r.getLocalName();
                switch (n) {
                    case "v" -> inV = false;
                    case "t" -> { if (inIs) { inV = false; } }
                    case "is" -> inIs = false;
                    case "c" -> {
                        String text = cell(type, val == null ? "" : val.toString(), strings);
                        if (row != null && !text.isBlank()) {
                            row.add(text.strip().replaceAll("\\s*\\R\\s*", " "));
                        }
                        val = null;
                        type = null;
                    }
                    case "row" -> {
                        if (row != null && !row.isEmpty()) {
                            out.append(String.join(" , ", row)).append('\n');
                        }
                        row = null;
                    }
                    default -> { }
                }
            } else if ((ev == XMLStreamConstants.CHARACTERS || ev == XMLStreamConstants.CDATA) && inV && val != null) {
                val.append(r.getText());
            }
        }
        r.close();
        return out.toString();
    }

    private static String cell(String type, String raw, List<String> strings) {
        if ("s".equals(type)) {
            try {
                int i = Integer.parseInt(raw.strip());
                return i >= 0 && i < strings.size() ? strings.get(i) : "";
            } catch (NumberFormatException e) {
                return "";
            }
        }
        if ("b".equals(type)) {
            return "1".equals(raw.strip()) ? "TRUE" : "FALSE";
        }
        if ("e".equals(type)) {
            return "";                                                   // #DIV/0!, #N/A ... nothing to read aloud
        }
        String s = raw.strip();
        if (s.matches("-?\\d+\\.\\d{6,}(E-?\\d+)?")) {                    // 0.30000000000000004 -> 0.3 (Excel stores the full double)
            try {
                s = new java.math.BigDecimal(s).round(new java.math.MathContext(10)).stripTrailingZeros().toPlainString();
            } catch (NumberFormatException e) {
                // keep as stored
            }
        }
        return s;
    }

    private static XMLStreamReader reader(byte[] xml) throws XMLStreamException {
        XMLInputFactory f = XMLInputFactory.newInstance();
        f.setProperty(XMLInputFactory.SUPPORT_DTD, false);
        f.setProperty(XMLInputFactory.IS_SUPPORTING_EXTERNAL_ENTITIES, false);
        f.setProperty(XMLInputFactory.IS_COALESCING, true);
        return f.createXMLStreamReader(new ByteArrayInputStream(xml));
    }

    private static byte[] readLimited(InputStream in) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[64 * 1024];
        long total = 0;
        int n;
        while ((n = in.read(buf)) > 0) {
            total += n;
            if (total > MAX_XML_BYTES) {
                throw new IOException("the workbook is too large to read");
            }
            out.write(buf, 0, n);
        }
        return out.toByteArray();
    }
}
