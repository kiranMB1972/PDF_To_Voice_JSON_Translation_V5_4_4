package com.org.pdfplatform.model;

/**
 * type: TEXT (readable), IMAGE_ONLY (picture/scan page), GARBLED_FONT (text layer exists but the font cannot be
 * decoded, e.g. legacy Nudi/Baraha Kannada fonts), NOT_READ (beyond the character limit).
 * Only TEXT blocks are ever spoken or translated.
 * For GARBLED_FONT the content holds the Tesseract language to read the page BY PICTURE with ("kan", "tam" ...), or "" when it is not known.
 */
public record TextBlockModel(String type, String content) {
    public static TextBlockModel text(String content) { return new TextBlockModel("TEXT", content); }
    public static TextBlockModel imageOnly() { return new TextBlockModel("IMAGE_ONLY", ""); }
    public static TextBlockModel garbled() { return new TextBlockModel("GARBLED_FONT", ""); }
    public static TextBlockModel garbled(String ocrLang) { return new TextBlockModel("GARBLED_FONT", ocrLang == null ? "" : ocrLang); }
    public static TextBlockModel notRead() { return new TextBlockModel("NOT_READ", ""); }
    /** V4.4.4.4.2: a page the edition's family-friendly filter skipped (School / Elders / Youth editions). */
    public static TextBlockModel blocked() { return new TextBlockModel("BLOCKED", ""); }
    public static TextBlockModel pending() { return new TextBlockModel("PENDING", ""); }
}
