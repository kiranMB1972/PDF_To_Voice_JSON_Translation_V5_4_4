package com.org.pdfplatform.pagecache;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class PageCacheStoreTest {

    @Test
    void keepsPagesPerDocumentAndGivesThemAllBackInOneCall(@TempDir Path dir) {
        PageCacheStore s = new PageCacheStore(dir.resolve("page-cache"), 1_000_000, 10_000);
        assertTrue(s.put("abc-123_kn_x_translate", 39, new PageCacheStore.Page("ನಮಸ್ಕಾರ\nಎರಡನೇ ಸಾಲು", false, "edge-translator")));
        assertTrue(s.put("abc-123_kn_x_translate", 0, new PageCacheStore.Page("same text", true, "none")));
        assertTrue(s.put("abc-123_ta_x_translate", 39, new PageCacheStore.Page("வணக்கம்", false, "Azure | cloud")));
        Map<Integer, PageCacheStore.Page> kn = s.all("abc-123_kn_x_translate");
        assertEquals(2, kn.size());
        assertEquals("ನಮಸ್ಕಾರ\nಎರಡನೇ ಸಾಲು", kn.get(39).text());
        assertEquals("edge-translator", kn.get(39).engine());
        assertTrue(kn.get(0).same());
        assertEquals("Azure   cloud", s.all("abc-123_ta_x_translate").get(39).engine());
        assertTrue(s.all("unknown").isEmpty());
        assertEquals(3L, s.status().get("pages"));
        assertEquals(2L, s.status().get("documents"));
    }

    @Test
    void refusesNamesThatCouldLeaveTheFolderAndBadPages(@TempDir Path dir) {
        PageCacheStore s = new PageCacheStore(dir.resolve("page-cache"), 1_000_000, 100);
        PageCacheStore.Page p = new PageCacheStore.Page("text", false, "e");
        assertFalse(s.put("..", 1, p));
        assertFalse(s.put("../outside", 1, p));
        assertFalse(s.put("a/b", 1, p));
        assertFalse(s.put("a\\b", 1, p));
        assertFalse(s.put("", 1, p));
        assertFalse(s.put("ok", -1, p));
        assertFalse(s.put("ok", 1, new PageCacheStore.Page("   ", false, "e")));
        assertFalse(s.put("ok", 1, new PageCacheStore.Page("x".repeat(101), false, "e")));
        assertTrue(s.all("..").isEmpty());
        assertFalse(Files.exists(dir.resolve("outside")));
    }

    @Test
    void stopsKeepingWhenFullAndIsEmptyAfterClear(@TempDir Path dir) {
        PageCacheStore s = new PageCacheStore(dir.resolve("page-cache"), 60, 1000);
        assertTrue(s.put("doc", 1, new PageCacheStore.Page("a".repeat(40), false, "e")));
        assertFalse(s.put("doc", 2, new PageCacheStore.Page("b".repeat(40), false, "e")), "full: not kept, no error");
        assertTrue(s.put("doc", 1, new PageCacheStore.Page("c".repeat(45), false, "e")), "replacing a page counts only the difference");
        assertEquals(1, s.clear());
        assertTrue(s.all("doc").isEmpty());
        assertEquals(0L, s.status().get("bytes"));
        assertTrue(s.put("doc", 2, new PageCacheStore.Page("b".repeat(40), false, "e")), "room again after clear");
    }
}
