package com.org.pdfplatform.darcl;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** V5.2 - the shadow DARCL writes only while no real robot is beating. */
class ShadowBeatTest {

    @Test
    void writesWhenThereIsNoHeartbeatAtAll() {
        assertTrue(ShadowBeat.shouldWrite(-1, ""));
    }

    @Test
    void staysSilentWhileARealRobotBeats() {
        assertFalse(ShadowBeat.shouldWrite(3_000, "robot=DARCL\npid=12\nservice=pdf-voice:8089:UP\n"));
    }

    @Test
    void takesOverWhenTheRobotsBeatWentStale() {
        assertTrue(ShadowBeat.shouldWrite(25_000, "robot=DARCL\npid=12\nservice=pdf-voice:8089:UP\n"));
    }

    @Test
    void refreshesItsOwnBeat() {
        assertTrue(ShadowBeat.shouldWrite(4_000, "robot=DARCL\nmode=shadow\npid=7\n"));
    }

    @Test
    void bodyHasTheServiceLinesTheStatusAnswerReads() {
        String b = ShadowBeat.body(42, "2026-11-29T20:00:00", List.of("pdf-voice:8089", "games-service:8095"), List.of(true, false));
        assertTrue(b.contains("mode=shadow"));
        assertTrue(b.contains("service=pdf-voice:8089:UP\n"));
        assertTrue(b.contains("service=games-service:8095:DOWN\n"));
    }

    @Test
    void parsesTheRobotServiceList() {
        assertEquals(List.of("games-service:8095", "camel-json-lane:8102", "pdf-voice:8089"),
                ShadowBeat.parseServices("games-service:8095, camel-json-lane:8102? ,bad entry,pdf-voice:8089"));
        assertTrue(ShadowBeat.parseServices(null).isEmpty());
    }
}
