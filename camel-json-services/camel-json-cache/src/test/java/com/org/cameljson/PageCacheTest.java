package com.org.cameljson;

import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class PageCacheTest {
    static String k(int i) { return String.format("%064d", i); }

    @Test
    void storesFindsAndForgetsTheOldest() {
        PageCache c = new PageCache(10);
        for (int i = 0; i < 12; i++) c.putAll(List.of(Map.of("key", k(i), "translation", "page " + i)));
        Map<String, String> hits = c.lookup(List.of(k(0), k(1), k(11)));
        assertEquals(1, hits.size());
        assertEquals("page 11", hits.get(k(11)));
    }

    @Test
    void badEntriesAreIgnored() {
        PageCache c = new PageCache(10);
        assertEquals(0, c.putAll(List.of(Map.of("key", "short", "translation", "x"), Map.of("key", k(1), "translation", "  "))));
        assertTrue(c.lookup(List.of(k(1))).isEmpty());
    }
}
