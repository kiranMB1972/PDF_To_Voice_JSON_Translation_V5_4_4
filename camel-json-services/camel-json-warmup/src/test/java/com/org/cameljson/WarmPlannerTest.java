/* V5.0.2 - NEW separate Camel microservice: the model warm-up scheduler. */
package com.org.cameljson;

import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;

import static org.junit.jupiter.api.Assertions.assertEquals;

class WarmPlannerTest {
    private final AtomicLong now = new AtomicLong(1_000_000);
    private final SystemProbe.Snapshot calm = new SystemProbe.Snapshot(0.2, 4000, true);
    private final WarmPlanner p = new WarmPlanner(now::get, List.of("hi", "mr", "es", "fr", "ar", "fa"), 3, 20_000, 600_000, 0.6, 1200);

    private Map<String, Object> ask(List<String> ready, List<String> loaded, List<String> recent, boolean busy, SystemProbe.Snapshot s) { return p.next(ready, loaded, recent, busy, s); }

    @Test
    void neverLoadsWhileThePageIsBusy() {
        var r = ask(List.of("hi"), List.of("kn"), List.of(), true, calm);
        assertEquals("wait", r.get("action"));
        assertEquals("busy", r.get("reason"));
    }

    @Test
    void loadsTheLanguageUsedLastFirst_thenTheConfiguredOrder_oneAtATimeWithAGap() {
        var ready = List.of("hi", "es", "fa");
        var r1 = ask(ready, List.of("kn"), List.of("fa"), false, calm);
        assertEquals("load", r1.get("action"));
        assertEquals("fa", r1.get("lang"));                                   // used lately -> first
        assertEquals("loading-fa", ask(ready, List.of("kn"), List.of("fa"), false, calm).get("reason"));   // one in flight at a time
        p.report("fa", true);
        assertEquals("pacing", ask(ready, List.of("kn", "fa"), List.of("fa"), false, calm).get("reason"));  // 20 s gap
        now.addAndGet(21_000);
        assertEquals("hi", ask(ready, List.of("kn", "fa"), List.of("fa"), false, calm).get("lang"));
    }

    @Test
    void neverDownloads_onlyModelsThePageSaysAreReady_andNeverTwiceInARun() {
        var r = ask(List.of(), List.of("kn"), List.of(), false, calm);
        assertEquals("nothing-to-do", r.get("reason"));
        var l = ask(List.of("hi"), List.of("kn"), List.of(), false, calm);
        assertEquals("hi", l.get("lang"));
        p.report("hi", true);
        now.addAndGet(60_000);
        assertEquals("nothing-to-do", ask(List.of("hi"), List.of("kn"), List.of(), false, calm).get("reason"));   // hi was warmed; the page may have dropped it - not forced again
    }

    @Test
    void protectsTheLanguageBeingRead_stopsAtMaxLoaded() {
        assertEquals("enough-loaded", ask(List.of("hi"), List.of("kn", "ta", "te"), List.of(), false, calm).get("reason"));
    }

    @Test
    void waitsWhileThePcIsBusyOrShortOfMemory() {
        assertEquals("pc-busy", ask(List.of("hi"), List.of(), List.of(), false, new SystemProbe.Snapshot(0.9, 4000, true)).get("reason"));
        assertEquals("low-memory", ask(List.of("hi"), List.of(), List.of(), false, new SystemProbe.Snapshot(0.1, 800, true)).get("reason"));
        assertEquals("load", ask(List.of("hi"), List.of(), List.of(), false, new SystemProbe.Snapshot(-1, -1, false)).get("action"));   // unknown load is not a reason to hold back
    }

    @Test
    void aFailedModelIsLeftAloneForTenMinutes() {
        assertEquals("hi", ask(List.of("hi", "mr"), List.of(), List.of(), false, calm).get("lang"));
        p.report("hi", false);
        now.addAndGet(21_000);
        assertEquals("mr", ask(List.of("hi", "mr"), List.of(), List.of(), false, calm).get("lang"));
        p.report("mr", true);
        now.addAndGet(21_000);
        assertEquals("nothing-to-do", ask(List.of("hi"), List.of(), List.of(), false, calm).get("reason"));     // hi is blocked
        now.addAndGet(600_000);
        assertEquals("hi", ask(List.of("hi"), List.of(), List.of(), false, calm).get("lang"));
    }

    @Test
    void aLoadThatNeverAnswersIsGivenUpAfterNinetySeconds() {
        assertEquals("load", ask(List.of("hi"), List.of(), List.of(), false, calm).get("action"));
        now.addAndGet(91_000);
        assertEquals("nothing-to-do", ask(List.of("hi"), List.of(), List.of(), false, calm).get("reason"));     // marked failed, blocked
    }
}
