package com.org.pdfplatform.lang;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** The coloured how-to-fix card for Language Service / OCR problems (same shape as ErrorGuide.Guide, so the page shows its usual card). */
public final class LangGuide {

    private LangGuide() { }

    public static Map<String, Object> of(String code, String message, String guidance) {
        String headline, emoji;
        List<String> steps;
        switch (code == null ? "" : code) {
            case "LANG_SERVICE_OFFLINE" -> {
                headline = "The language service is not running"; emoji = "\uD83D\uDD0C";
                steps = List.of("Start it: docker compose -f docker-compose.microservices.yml up -d language-service", "Or run: cd language-service, then mvn spring-boot:run", "Press the button again.");
            }
            case "OCR_UNAVAILABLE", "OCR_LANGUAGE_MISSING" -> {
                headline = "Picture reading (OCR) is not installed"; emoji = "\uD83D\uDCF7";
                steps = List.of("The Docker image of the language service already has Tesseract and the Indian languages.", "Without Docker install Tesseract and its language data (kan, tam, tel, mal, urd, hin, mar, eng).", "Restart the language service.");
            }
            case "LANG_TIMEOUT", "OCR_TIMEOUT" -> {
                headline = "Reading the page took too long"; emoji = "\u23F3";
                steps = List.of("Try again - the first page after a start is the slowest.", "Add more language-service replicas: docker compose up -d --scale language-service=3", "Or choose a lower resolution.");
            }
            case "OCR_BAD_PAGE" -> {
                headline = "That page could not be turned into a picture"; emoji = "\uD83D\uDCC4";
                steps = List.of("Check that the page number exists in the PDF.", "Choose the PDF again and press Analyze.", "Try another page.");
            }
            default -> {
                headline = "The language service had a problem"; emoji = "\uD83E\uDDE9";
                steps = List.of("Press the button again.", "Look at the language service log for the reason.", "Everything else in the reader keeps working.");
            }
        }
        Map<String, Object> g = new LinkedHashMap<>();
        g.put("code", code);
        g.put("category", "TRANSLATION");
        g.put("emoji", emoji);
        g.put("headline", headline);
        g.put("reason", guidance == null || guidance.isBlank() ? message : guidance);
        g.put("steps", steps);
        g.put("tip", "Pages whose text can be read normally never need OCR.");
        return g;
    }
}
