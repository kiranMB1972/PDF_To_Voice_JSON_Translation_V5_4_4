/* V5.0.2 - NEW separate Camel microservice: the document page cache. */
package com.org.cameljson;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;
import java.util.TreeMap;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class DocStoreTest {
    @TempDir Path tmp;

    private static Map<Integer, String> pages(int from, int to, String body) {
        Map<Integer, String> m = new TreeMap<>();
        for (int i = from; i <= to; i++) m.put(i, body + " page " + i);
        return m;
    }

    @Test
    void storesAndReturnsPagesInOrderIncludingNonLatinText() {
        DocStore s = new DocStore(tmp.resolve("c"), 50_000_000);
        s.clear();
        assertEquals(3, s.put("doc-abcdef12", "a.pdf", Map.of(1, "ಕನ್ನಡ ಪಠ್ಯ", 2, "தமிழ்", 3, "text")));
        var got = s.get("doc-abcdef12", 2, 5);
        assertEquals(2, got.size());
        assertEquals(2, got.get(0).get("page"));
        assertEquals("தமிழ்", got.get(0).get("text"));
        assertTrue((Boolean) s.info("doc-abcdef12").get("known"));
    }

    @Test
    void refusesKeysThatCouldReachOtherFolders() {
        DocStore s = new DocStore(tmp.resolve("c"), 50_000_000);
        s.clear();
        assertEquals(0, s.put("../../etc/passwd", "x", Map.of(1, "t")));
        assertEquals(0, s.put("short", "x", Map.of(1, "t")));
        assertFalse(DocStore.validKey("a/b/c/d/e/f/g/h"));
        assertTrue(s.get("../x", 1, 3).isEmpty());
    }

    @Test
    void theOldestDocumentGoesFirstWhenTheFolderIsFull() {
        DocStore s = new DocStore(tmp.resolve("c"), 1_000_000);      // 1 MB limit (the smallest allowed)
        s.clear();
        String big = "x".repeat(150_000);
        s.put("doc-00000001", "1", Map.of(1, big, 2, big, 3, big));
        s.put("doc-00000002", "2", Map.of(1, big, 2, big, 3, big));
        s.get("doc-00000001", 1, 1);                                   // document 1 is read: it is now the newest
        s.put("doc-00000003", "3", Map.of(1, big, 2, big, 3, big));    // 1.35 MB in total -> something must go
        assertTrue((Boolean) s.info("doc-00000001").get("known"));
        assertFalse((Boolean) s.info("doc-00000002").get("known"));
        assertTrue((Boolean) s.info("doc-00000003").get("known"));
    }

    @Test
    void clearDeletesEverythingFromDisk() throws Exception {
        Path dir = tmp.resolve("c");
        DocStore s = new DocStore(dir, 50_000_000);
        s.clear();
        s.put("doc-abcdef12", "a", pages(1, 5, "hello"));
        assertTrue(Files.exists(dir.resolve("doc-abcdef12").resolve("1.txt")));
        s.clear();
        assertFalse(Files.exists(dir.resolve("doc-abcdef12")));
        assertFalse((Boolean) s.info("doc-abcdef12").get("known"));
    }
}
