package com.org.pdfplatform.prewarm;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.FileTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class PrewarmStoreTest {

    @TempDir Path tmp;

    static byte[] sample() {
        byte[] b = new byte[300_000];
        for (int i = 0; i < b.length; i++) {
            b[i] = (byte) ((i * 31 + 7) & 255);
        }
        return b;
    }

    @Test
    void fingerprintIsTheSameTheBrowserMakes() throws Exception {
        // the value js/trans-cache.js fingerprint() gives for the same bytes (SHA-256 of the first 256 KB, 24 hex characters, "-", size)
        assertEquals("d30eb241f95e7c37c033251a-300000", PrewarmStore.fingerprint(sample()));
        Path f = tmp.resolve("a.pdf");
        Files.write(f, sample());
        assertEquals("d30eb241f95e7c37c033251a-300000", PrewarmStore.fingerprint(f));
    }

    @Test
    void languagesNewestFirstWithoutDuplicates() {
        PrewarmStore s = new PrewarmStore(tmp);
        s.rememberLanguage("kn");
        s.rememberLanguage("ta");
        s.rememberLanguage("kn");
        s.rememberLanguage("../x");
        s.rememberLanguage("te");
        s.rememberLanguage("ml");
        s.rememberLanguage("hi");
        assertEquals(List.of("hi", "ml", "te", "kn"), s.languages());
    }

    @Test
    void pagesRoundTripAndBadNamesRefused() {
        PrewarmStore s = new PrewarmStore(tmp);
        assertTrue(s.putPage("abc12345-10", "ta", 2, new PrewarmStore.Page("வணக்கம்\nஇரண்டாம் வரி", "darcl-google")));
        assertFalse(s.putPage("../../etc", "ta", 2, new PrewarmStore.Page("x", "e")));
        assertFalse(s.putPage("abc12345-10", "t/a", 2, new PrewarmStore.Page("x", "e")));
        assertTrue(s.hasPage("abc12345-10", "ta", 2));
        PrewarmStore.Page p = s.pages("abc12345-10", "ta").get(2);
        assertEquals("வணக்கம்\nஇரண்டாம் வரி", p.text());
        assertEquals("darcl-google", p.engine());
        assertTrue(s.pages("abc12345-10", "kn").isEmpty());
    }

    @Test
    void lastDocumentKeepsNameAndFingerprint() throws Exception {
        PrewarmStore s = new PrewarmStore(tmp);
        assertTrue(s.lastDocument().isEmpty());
        s.rememberDocument(sample(), "10th std English.pdf");
        PrewarmStore.LastDoc d = s.lastDocument().orElseThrow();
        assertEquals("10th std English.pdf", d.fileName());
        assertEquals("d30eb241f95e7c37c033251a-300000", d.fp());
        assertEquals(300_000, Files.size(d.file()));
    }

    @Test
    void pruneKeepsTheNewestDocuments() throws Exception {
        PrewarmStore s = new PrewarmStore(tmp);
        for (int i = 0; i < 8; i++) {
            String fp = "doc0000" + i + "-1";
            s.putPage(fp, "kn", 0, new PrewarmStore.Page("t", "e"));
            Files.setLastModifiedTime(tmp.resolve("pages").resolve(fp), FileTime.fromMillis(1_000_000L * (i + 1)));
        }
        assertEquals(3, s.prune());
        assertFalse(s.hasPage("doc00000-1", "kn", 0));
        assertTrue(s.hasPage("doc00007-1", "kn", 0));
    }
}
