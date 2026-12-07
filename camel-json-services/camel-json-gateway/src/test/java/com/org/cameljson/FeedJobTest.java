package com.org.cameljson;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class FeedJobTest {
    @Test
    void pagesSettleOnceAndArriveInSettleOrder() {
        FeedJob j = new FeedJob("en", "kn", "standard|translate", "json");
        j.add(5, "page five"); j.add(6, "page six"); j.add(1, "page one");
        assertFalse(j.done());
        assertTrue(j.settle(j.items().get(1), "CACHED", "ಆರು", "cache"));
        assertFalse(j.settle(j.items().get(1), "HUB", "again", "hub"));      // a second answer for the same page is ignored
        j.settle(j.items().get(0), "EDGE", "", "edge-browser");
        assertEquals(2, j.settledCount());
        assertEquals(6, j.settledFrom(0).get(0).page());
        assertEquals(1, j.settledFrom(1).size());
        assertEquals(0, j.settledFrom(5).size());
        j.settle(j.items().get(2), "EDGE", "", "edge-browser");
        assertTrue(j.done());
    }
}
