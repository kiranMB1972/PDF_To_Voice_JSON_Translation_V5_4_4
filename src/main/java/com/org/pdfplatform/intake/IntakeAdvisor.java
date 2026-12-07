package com.org.pdfplatform.intake;

import org.springframework.stereotype.Service;

import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;

/**
 * V5.3.3 - the "smart Analyze" brain (own microservice, own controller). After Analyze the page tells it what it found; it judges HOW the file must be read
 * and WHAT the person must do next, in words a first-time user understands. The page then leads the person (scrolls to the button, the robot points).
 * Pure logic, no I/O, no state: it never blocks and can never break Analyze (the page keeps its own rule when this service does not answer).
 */
@Service
public class IntakeAdvisor {

    public static final String PLAY = "PLAY", OCR_PAGE = "OCR_PAGE", OCR_ALL = "OCR_ALL", NONE = "NONE";

    public Map<String, Object> advise(String fileName, boolean hasPageButton, boolean hasAllButton, int readablePages) {
        String kind = kindOf(fileName);
        boolean picture = kind.equals("PICTURE");
        String action, target, message, steps;
        if (hasPageButton) {
            action = OCR_PAGE; target = "ocrPageBtn";
            message = picture ? "This is a picture. Press this button and I will read the words in it."
                              : "This page is only a picture. Press this button and I will read its words.";
            steps = "1. Check the language of the page.  2. Press the glowing button.  3. Press Play.";
        } else if (hasAllButton) {
            action = OCR_ALL; target = "ocrAllBtn";
            message = "These pages are scans. Press this button and I will read them all by picture.";
            steps = "1. Press the glowing button.  2. Wait for the pages to appear.  3. Press Play.";
        } else if (readablePages > 0) {
            action = PLAY; target = "playBtn";
            message = "The text is ready. Press Play and I will read it aloud.";
            steps = "1. Choose the language.  2. Press Play.";
        } else {
            action = NONE; target = "";
            message = "I found nothing to read in this file. Choose another file.";
            steps = "";
        }
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("kind", kind);
        m.put("action", action);
        m.put("target", target);
        m.put("message", message);
        m.put("steps", steps);
        return m;
    }

    /** What the person chose, judged by its name: they need not know the difference. */
    public static String kindOf(String fileName) {
        String n = fileName == null ? "" : fileName.toLowerCase(Locale.ROOT);
        if (n.matches(".*\\.(png|jpe?g|gif|bmp|tiff?)$")) return "PICTURE";
        if (n.endsWith(".pdf")) return "PDF";
        if (n.matches(".*\\.(docx|rtf)$")) return "DOCUMENT";
        if (n.endsWith(".txt")) return "TEXT";
        return "UNKNOWN";
    }
}
