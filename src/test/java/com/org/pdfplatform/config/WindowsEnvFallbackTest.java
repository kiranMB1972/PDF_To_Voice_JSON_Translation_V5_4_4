package com.org.pdfplatform.config;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import org.junit.jupiter.api.Test;

class WindowsEnvFallbackTest {

    @Test
    void readsTheValueFromRegQueryOutput() {
        String out = "\r\nHKEY_CURRENT_USER\\Environment\r\n    AIVEN_PASSWORD    REG_SZ    s3cret pass\r\n\r\n";
        assertEquals("s3cret pass", WindowsEnvFallback.parse(out, "AIVEN_PASSWORD"));
    }

    @Test
    void anotherNameOrNoValueGivesNull() {
        String out = "HKEY_CURRENT_USER\\Environment\r\n    AIVEN_USER    REG_SZ    avnadmin\r\n";
        assertNull(WindowsEnvFallback.parse(out, "AIVEN_PASSWORD"));
        assertNull(WindowsEnvFallback.parse("ERROR: The system was unable to find the specified registry key or value.", "AIVEN_PASSWORD"));
    }
}
