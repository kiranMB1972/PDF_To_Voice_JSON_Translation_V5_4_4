package com.org.pdfplatform.dbsecret;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class DbSecretLocatorTest {

    @Test
    void readsRegOutput() {
        assertEquals("p@ss word", DbSecretLocator.parse("\r\nHKEY_CURRENT_USER\\Environment\r\n    AIVEN_PASSWORD    REG_SZ    p@ss word\r\n", "AIVEN_PASSWORD"));
        assertNull(DbSecretLocator.parse("ERROR: The system was unable to find the specified registry key or value.", "AIVEN_PASSWORD"));
        assertNull(DbSecretLocator.parse(null, "AIVEN_PASSWORD"));
    }

    @Test
    void secretFileWithPasswordIsUsedAndExampleTextIsNot(@TempDir Path dir) throws Exception {
        Path good = dir.resolve("good.properties"), example = dir.resolve("example.properties");
        Files.writeString(good, "spring.datasource.username=avnadmin\nspring.datasource.password=abc123\n");
        Files.writeString(example, "spring.datasource.password=PUT-THE-AIVEN-PASSWORD-HERE\n");
        Map<String, Object> found = new HashMap<>();
        assertFalse(DbSecretLocator.fromFile(example, found));
        assertTrue(found.isEmpty());
        assertTrue(DbSecretLocator.fromFile(good, found));
        assertEquals("abc123", found.get("spring.datasource.password"));
        assertEquals("avnadmin", found.get("spring.datasource.username"));
        assertFalse(DbSecretLocator.fromFile(dir.resolve("missing.properties"), found));
    }

    @Test
    void homeFileIsLookedAtFirst() {
        assertTrue(DbSecretLocator.candidateFiles().get(0).toString().contains(".pdfvoice"));
    }
}
