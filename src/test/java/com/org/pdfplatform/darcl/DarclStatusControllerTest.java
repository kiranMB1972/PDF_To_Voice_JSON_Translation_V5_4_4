package com.org.pdfplatform.darcl;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** V5.4.4 - the status answer shows what DARCL did and which service listens but does not answer. */
class DarclStatusControllerTest {

    @TempDir Path dir;

    private Map<String, Object> statusOf(String heartbeat) throws Exception {
        Files.createDirectories(dir.resolve("logs"));
        Files.writeString(dir.resolve("logs/darcl.heartbeat"), heartbeat);
        return new DarclStatusController(dir.toString()).status();
    }

    @Test
    @SuppressWarnings("unchecked")
    void showsActionsAndAHungService() throws Exception {
        Map<String, Object> m = statusOf("robot=DARCL\npid=1\nservice=games-service:8095:UP\nservice=pdf-voice:8089:HUNG\n"
                + "action=2026-12-07T12:40:00 pdf-voice listens on port 8089 but has not answered for 6 checks - restarting it\n");
        assertEquals(Boolean.TRUE, m.get("on"));
        assertEquals(List.of("pdf-voice:8089"), m.get("hung"));
        assertEquals(1, ((List<String>) m.get("actions")).size());
        assertTrue(((String) m.get("hint")).contains("pdf-voice:8089 not answering"));
    }

    @Test
    @SuppressWarnings("unchecked")
    void aHealthyRobotHasNoActionsAndTheOldHint() throws Exception {
        Map<String, Object> m = statusOf("robot=DARCL\npid=1\nservice=pdf-voice:8089:UP\n");
        assertTrue(((List<String>) m.get("actions")).isEmpty());
        assertTrue(((List<String>) m.get("hung")).isEmpty());
        assertEquals("robot", m.get("mode"));
    }
}
