/* V5.0.2 - NEW separate Camel microservice: the long-job lane. */
package com.org.cameljson;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;

class LaneStatsTest {
    @Test
    void countsOutcomesSeparately() {
        LaneStats s = new LaneStats();
        s.accepted(); s.accepted(); s.accepted();
        s.start(); s.finished("DONE"); s.end();
        s.start(); s.finished("FAILED"); s.end();     // a bad PDF: counted as a failed job, never as lost
        s.handedBack();
        var m = s.snapshot(0);
        assertEquals(3L, m.get("accepted"));
        assertEquals(1L, m.get("done"));
        assertEquals(1L, m.get("failedJobs"));
        assertEquals(1L, m.get("handedBackToMainApp"));
        assertEquals(0, m.get("running"));
    }
}
