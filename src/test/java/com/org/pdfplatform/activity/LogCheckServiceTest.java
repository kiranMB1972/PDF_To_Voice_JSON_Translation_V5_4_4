package com.org.pdfplatform.activity;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** V5.4 - the Log check sees EVERY service (owner: "nothing should be hidden"), keeps a stack trace with its error, reads both date styles, and makes the e-mail report. */
class LogCheckServiceTest {

    @Test
    void everyServiceIsListedFailuresKeepTheirStackTraceAndTheReportHasAll(@TempDir Path home) throws Exception {
        LocalDate d = LocalDate.now();
        Path ed = home.resolve("dist/PDF_Voice_general"), logs = ed.resolve("logs"), app = home.resolve("appdata");
        Files.createDirectories(logs); Files.createDirectories(ed.resolve("config")); Files.createDirectories(app);
        Files.writeString(ed.resolve("config/robot.properties"), "services=games-service:18595,language-service:18596,pdf-voice:18589\n");
        Files.writeString(logs.resolve("activity-" + d + ".log"), d + " 10:00:01 | ACTION | page | Play pressed\n" + d + " 10:00:05 | ERROR | page | The voice could not speak\n");
        Files.writeString(logs.resolve("games-service.log"), "2020-01-01T10:00:00.000  INFO an old day\n" + d + "T10:02:00.000+05:30 ERROR 1 --- [main] Application run failed\n"
                + "java.lang.IllegalStateException: boom\n\tat com.x.Y.z(Y.java:10)\n" + d + "T10:03:00.000+05:30  INFO fine\n");
        Files.writeString(app.resolve("vault.log"), d.format(DateTimeFormatter.ofPattern("dd/MM/yyyy")) + " 10:04:00  [vault] FAILED to copy Edge-Models\n");

        LogCheckService s = new LogCheckService(logs.toString(), "5.4", ed.toString(), app.toString());
        Map<String, Map<String, Object>> src = s.sources(d).get().stream().collect(Collectors.toMap(m -> (String) m.get("name"), m -> m));
        assertTrue(src.keySet().containsAll(List.of("page (8089 screen)", "games-service", "language-service", "pdf-voice", "edition-studio", "cosmos-service", "vault")), src.keySet().toString());
        assertEquals("not started", src.get("language-service").get("state"), "a service without a log is still listed - nothing hides by not writing");
        assertEquals(4, src.get("games-service").get("lines"), "only the lines of the chosen day - the old day is left out, the stack trace stays with its error");

        String fails = s.view(d, "all", true, 100).get();
        assertTrue(fails.contains("Application run failed") && fails.contains("IllegalStateException") && fails.contains("at com.x.Y.z"), fails);
        assertTrue(fails.contains("The voice could not speak") && fails.contains("FAILED to copy Edge-Models"), fails);
        assertFalse(fails.contains("INFO fine") || fails.contains("Play pressed"), "failures only");

        String report = s.report(d).get();
        assertTrue(report.contains("EVERY SERVICE") && report.contains("language-service") && report.contains("Play pressed") && report.contains("boom"), report);
        assertTrue(s.fileName(d).matches("WebNine_Log_[A-Za-z0-9-]+_" + d + "\\.txt"));
    }
}
