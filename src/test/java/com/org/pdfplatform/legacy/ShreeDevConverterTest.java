package com.org.pdfplatform.legacy;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

class ShreeDevConverterTest {

    @Test
    void preBaseISignAndHalfConsonantsAreReordered() {
        assertEquals("\u092D\u0935\u0924\u093F", ShreeDevConverter.convert("^d{V"));            // bhavati
        assertEquals("\u0905\u0938\u094D\u0924\u093F", ShreeDevConverter.convert("Ap\u00F1V"));   // asti
    }

    @Test
    void visargaAndDandaAreWritten() {
        assertEquals("\u0926\u0947\u0935\u0903", ShreeDevConverter.convert("Xod:"));
        assertEquals("\u0905\u0938\u094D\u0924\u093F\u0964", ShreeDevConverter.convert("Ap\u00F1V&"));
    }

    @Test
    void plainEnglishLinesAreLeftAlone() {
        assertEquals("Karnataka Education Department", ShreeDevConverter.convert("Karnataka Education Department"));
    }

    @Test
    void anEnglishPageIsNeverTreatedAsShreeDev() {
        assertFalse(ShreeDevConverter.convertible("The quick brown fox jumps over the lazy dog. Reading every day makes me smart and kind to all people."));
    }
}
