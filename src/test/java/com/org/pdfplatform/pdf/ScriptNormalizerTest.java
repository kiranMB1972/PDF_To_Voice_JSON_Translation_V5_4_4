package com.org.pdfplatform.pdf;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ScriptNormalizerTest {

    @Test
    void arabicPresentationFormsBecomePlainLetters() {
        assertEquals("\u0627\u0644", ScriptNormalizer.normalize("\u0627\uFEDF"), "initial lam -> lam");
        assertEquals("\u0644\u0627", ScriptNormalizer.normalize("\uFEFB"), "the lam-alef ligature -> lam + alef");
        assertEquals("\u0628", ScriptNormalizer.normalize("\uFE91"));
        assertEquals("abc \u0627 def", ScriptNormalizer.normalize("abc \uFE8D def"), "other text is left alone");
    }

    @Test
    void tatweelIsRemoved() {
        assertEquals("\u0645\u062D\u0645\u062F", ScriptNormalizer.normalize("\u0645\u062D\u0640\u0640\u0645\u062F"));
    }

    @Test
    void indicTextIsComposed() {
        assertEquals("\u0CCA", ScriptNormalizer.normalize("\u0CC6\u0CC2"), "Kannada o = e + uu sign");
        String marathi = "\u092E\u093E\u091D\u093E \u0926\u0947\u0936";
        assertEquals(marathi, ScriptNormalizer.normalize(marathi), "already composed text is unchanged");
        assertEquals("", ScriptNormalizer.normalize(null));
        assertTrue(ScriptNormalizer.normalize("plain English").equals("plain English"));
    }
}
