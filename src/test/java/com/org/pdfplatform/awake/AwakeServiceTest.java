package com.org.pdfplatform.awake;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** V5.4.4 - the AWAKE GUARD: rest when unused, wake at once on a mouse move / request, Camel services poked, everything logged. */
class AwakeServiceTest {

    @TempDir Path dir;

    private final AtomicLong now = new AtomicLong(1_000_000);
    private final List<String> priority = Collections.synchronizedList(new ArrayList<>());

    private AwakeService guard(List<Integer> camelPorts, java.util.function.IntPredicate up, long autoRestMs) {
        return new AwakeService(dir.resolve("logs/awake-guard.log"), low -> priority.add(low ? "LOW" : "NORMAL"),
                AwakeService.camel(up), camelPorts, 8000, autoRestMs, now::get, false, false);
    }

    @Test
    void restLowersPriorityOnceAndWakeRestoresIt() {
        AwakeService a = guard(List.of(), p -> true, 0);
        a.rest("page hidden");
        a.rest("page hidden again");                         // a second rest changes nothing
        a.drain();
        assertTrue(a.isResting());
        assertEquals(List.of("LOW"), priority);

        Map<String, Object> m = a.wake("mouse moved over the page", 0).join();
        a.drain();
        assertFalse(a.isResting());
        assertEquals(Boolean.TRUE, m.get("woke"));
        assertEquals(List.of("LOW", "NORMAL"), priority);
        assertEquals(1L, m.get("rests"));
        assertEquals(1L, m.get("wakes"));
    }

    @Test
    void wakeWithoutRestIsHarmlessAndNotCounted() {
        AwakeService a = guard(List.of(), p -> true, 0);
        Map<String, Object> m = a.wake("mouse", 0).join();
        a.drain();
        assertEquals(Boolean.FALSE, m.get("woke"));
        assertEquals(0L, m.get("wakes"));
        assertTrue(priority.isEmpty());
    }

    @Test
    void anyRealRequestEndsTheRest() {
        AwakeService a = guard(List.of(), p -> true, 0);
        a.rest("unused");
        a.touch("/api/v1/pdf/analyze");
        a.drain();
        assertFalse(a.isResting());
        assertEquals("request /api/v1/pdf/analyze", a.state().get("lastWakeReason"));
    }

    @Test
    void pingDoesNotEndTheRest() {
        AwakeService a = guard(List.of(), p -> true, 0);
        a.rest("hidden");
        a.ping();
        assertTrue(a.isResting());
    }

    @Test
    void camelServicesArePokedInParallelAndReported() {
        AwakeService a = guard(List.of(8098, 8099, 8104), p -> p != 8099, 0);
        Map<String, Object> m = a.wake("mouse", 0).join();
        @SuppressWarnings("unchecked") Map<String, Boolean> camel = (Map<String, Boolean>) m.get("camel");
        assertEquals(Boolean.TRUE, camel.get("8098"));
        assertEquals(Boolean.FALSE, camel.get("8099"));
        assertEquals(Boolean.TRUE, camel.get("8104"));
        assertEquals(2L, m.get("camelAwake"));
    }

    @Test
    void aCamelServiceThatThrowsCountsAsAsleepAndNeverBreaksTheWake() {
        AwakeService a = guard(List.of(8102), p -> { throw new IllegalStateException("boom"); }, 0);
        Map<String, Object> m = a.wake("key", 0).join();
        assertEquals(0L, m.get("camelAwake"));
    }

    @Test
    void autoRestOnlyAfterTheQuietTime() {
        AwakeService a = guard(List.of(), p -> true, 20 * 60_000L);
        now.addAndGet(19 * 60_000L);
        a.autoRest();
        assertFalse(a.isResting());
        now.addAndGet(2 * 60_000L);
        a.autoRest();
        assertTrue(a.isResting());
    }

    @Test
    void everyRestWakeAndLongWaitIsLoggedForLogCheck() throws Exception {
        AwakeService a = guard(List.of(), p -> true, 0);
        a.rest("page hidden 5 min");
        now.addAndGet(90_000);
        a.wake("mouse moved", 23_000).join();
        a.drain();
        String log = Files.readString(dir.resolve("logs/awake-guard.log"));
        assertTrue(log.contains("REST   page hidden 5 min"));
        assertTrue(log.contains("WAKE   mouse moved - after 90 s of rest"));
        assertTrue(log.contains("WARN   the page waited 23 s"));
    }

    @Test
    void kongIsCheckedOnEveryWakeBesideCamel() {
        AwakeService a = guard(List.of(8098), p -> p == 8098, 0);
        assertEquals("not checked", a.state().get("kong"));
        assertEquals("not running", a.wake("mouse", 0).join().get("kong"));
        AwakeService b = guard(List.of(), p -> true, 0);
        assertEquals("UP", b.wake("mouse", 0).join().get("kong"));
    }

    @Test
    void portsAndReasonsAreCleaned() {
        assertEquals(List.of(8098, 8104), AwakeService.parsePorts(" 8098, x, 8104;8098 "));
        assertTrue(AwakeService.parsePorts(null).isEmpty());
        assertEquals("a b", AwakeService.clean("a\r\nb", "d"));
        assertEquals("d", AwakeService.clean("  ", "d"));
        assertEquals(120, AwakeService.clean("x".repeat(500), "d").length());
    }
}
