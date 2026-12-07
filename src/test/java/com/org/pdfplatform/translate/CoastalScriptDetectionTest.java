package com.org.pdfplatform.translate;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;

/** V4.4.3: Arabic, Persian and Urdu PDFs are told apart; every other detection stays as it was. */
class CoastalScriptDetectionTest {

    private static final String ARABIC = "\u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0639\u0631\u0628\u064A\u0629 \u0647\u064A \u0644\u063A\u0629 \u062C\u0645\u064A\u0644\u0629 \u0641\u064A \u0627\u0644\u0639\u0627\u0644\u0645";
    private static final String PERSIAN = "\u0627\u06CC\u0646 \u06CC\u06A9 \u06A9\u062A\u0627\u0628 \u0627\u0633\u062A \u06A9\u0647 \u0628\u0631\u0627\u06CC \u06A9\u0648\u062F\u06A9\u0627\u0646 \u0646\u0648\u0634\u062A\u0647 \u0634\u062F\u0647 \u0627\u0633\u062A";
    private static final String URDU = "\u06CC\u06C1 \u0627\u06CC\u06A9 \u06A9\u062A\u0627\u0628 \u06C1\u06D2 \u062C\u0648 \u0628\u0686\u0648\u06BA \u06A9\u06D2 \u0644\u06CC\u06D2 \u0644\u06A9\u06BE\u06CC \u06AF\u0626\u06CC \u06C1\u06D2";
    private static final String MARATHI = "\u092E\u093E\u091D\u093E \u0926\u0947\u0936 \u092D\u093E\u0930\u0924 \u0906\u0939\u0947 \u0906\u0923\u093F \u092E\u0932\u093E \u092E\u093E\u091D\u094D\u092F\u093E \u0926\u0947\u0936\u093E\u091A\u093E \u0916\u0942\u092A \u0905\u092D\u093F\u092E\u093E\u0928 \u0906\u0939\u0947 \u0936\u093E\u0933\u093E";
    private static final String KANNADA = "\u0CA8\u0CA8\u0CCD\u0CA8 \u0CA6\u0CC7\u0CB6 \u0CAD\u0CBE\u0CB0\u0CA4";

    @Test
    void documentLanguageSeparatesArabicPersianUrdu() {
        assertEquals("ar", ScriptDetector.detectSource(ARABIC));
        assertEquals("fa", ScriptDetector.detectSource(PERSIAN));
        assertEquals("ur", ScriptDetector.detectSource(URDU));
    }

    @Test
    void whenTheLettersDoNotSayItUrduStaysTheAnswer() {
        assertEquals("ur", ScriptDetector.detectSource("\u0627\u0644 \u0628\u0627"));
        assertEquals("ur", ScriptDetector.detect(ARABIC), "detect() itself is unchanged: every Arabic-script text is ur for the translation checks");
    }

    @Test
    void otherLanguagesAreUntouched() {
        assertEquals("mr", ScriptDetector.detectSource(MARATHI));
        assertEquals("kn", ScriptDetector.detectSource(KANNADA));
        assertEquals("en", ScriptDetector.detectSource("Good morning children"));
    }

    @Test
    void latinTextIsEnglishSpanishOrFrench() {
        assertEquals("es", ScriptDetector.detectSource("Buenos d\u00EDas, ni\u00F1os. Hoy aprendemos sobre los \u00E1rboles. Los \u00E1rboles nos dan sombra y frutos. Debemos protegerlos."));
        assertEquals("fr", ScriptDetector.detectSource("Bonjour les enfants. Aujourd'hui nous apprenons sur les arbres. Les arbres nous donnent de l'ombre et des fruits. Nous devons les prot\u00E9ger."));
        assertEquals("en", ScriptDetector.detectSource("Good morning, children. Today we will learn about trees and how they help us. The trees give us shade and fruit."));
        assertEquals("en", ScriptDetector.detectSource("Hola"), "too short to say");
        assertEquals("en", ScriptDetector.detect("Buenos d\u00EDas, ni\u00F1os. Hoy aprendemos sobre los \u00E1rboles."), "detect() itself is unchanged");
    }
}
