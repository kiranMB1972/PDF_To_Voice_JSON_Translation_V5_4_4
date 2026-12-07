package com.org.pdfplatform.activity;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ActivityLogServiceTest {

    @TempDir
    Path dir;

    @Test
    void writesOneCleanLinePerEntry() throws Exception {
        ActivityLogService s = new ActivityLogService(dir.toString(), true);
        int n = s.write(List.of(Map.of("type", "input", "source", "games", "text", "Opened | Typing\nRacer"), Map.of("type", "weird", "text", "x"))).get();
        assertEquals(2, n);
        List<String> lines = Files.readAllLines(dir.resolve("activity-" + LocalDate.now() + ".log"));
        assertEquals(2, lines.size());
        assertTrue(lines.get(0).contains("| INPUT | games | Opened / Typing Racer"));
        assertTrue(lines.get(1).contains("| ACTION | page | x"));
    }

    @Test
    void switchedOffWritesNothing() throws Exception {
        ActivityLogService s = new ActivityLogService(dir.toString(), false);
        assertEquals(0, s.write(List.of(Map.of("text", "x"))).get());
        assertFalse(Files.exists(dir.resolve("activity-" + LocalDate.now() + ".log")));
    }

    @Test
    void longTextIsCut() {
        assertTrue(ActivityLogService.clean("a".repeat(1000), 400).length() <= 403);
    }

    @Test
    void todayReturnsTheLastLines() throws Exception {
        ActivityLogService s = new ActivityLogService(dir.toString(), true);
        s.write(List.of(Map.of("text", "one"), Map.of("text", "two"), Map.of("text", "three"))).get();
        String t = s.today(2).get();
        assertFalse(t.contains("one"));
        assertTrue(t.contains("two") && t.contains("three"));
    }
}
