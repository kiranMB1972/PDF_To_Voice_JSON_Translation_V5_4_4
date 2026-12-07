package com.org.pdfplatform.darcl;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * V5.0.1 - NEW. Is DARCL (the robot, robot.jar - started by Run_All.bat / Application_run.bat of an edition) watching the services?
 * Why the chip said "Off" although Run_All.bat was running: nothing told the application that the robot was there. The robot now writes a
 * heartbeat file (logs/darcl.heartbeat, every few seconds, with the state of each service) in the folder it runs; this answer reads it.
 * Fresh (younger than 20 s) = On. Looked for in: -Ddarcl.home (set by the robot), the working folder, and dist/PDF_Voice_general (Run_All.bat).
 */
@RestController
@RequestMapping("/api/v1/darcl")
public class DarclStatusController {
    static final long FRESH_MS = 20_000;
    private final String home;

    public DarclStatusController(@Value("${darcl.home:}") String home) { this.home = home; }

    @GetMapping("/status")
    public Map<String, Object> status() {
        Map<String, Object> m = new LinkedHashMap<>();
        Path hb = find();
        long age = -1;
        String body = "";
        if (hb != null) {
            try { age = System.currentTimeMillis() - Files.getLastModifiedTime(hb).toMillis(); body = Files.readString(hb, StandardCharsets.UTF_8); } catch (IOException e) { age = -1; }
        }
        boolean on = age >= 0 && age < FRESH_MS;
        m.put("name", "DARCL");
        m.put("on", on);
        m.put("ageMs", age);
        m.put("heartbeat", hb == null ? null : hb.toString());
        List<String> services = new ArrayList<>();
        for (String line : body.split("\\R")) if (line.startsWith("service=")) services.add(line.substring(8));
        m.put("services", services);
        /* V5.4.4: what DARCL DID lately (the robot writes "action=..." lines: a frozen service restarted, the PC woke from sleep) and which service is listening but not answering */
        List<String> actions = new ArrayList<>(), hung = new ArrayList<>();
        for (String line : body.split("\\R")) {
            if (line.startsWith("action=")) actions.add(line.substring(7));
            if (line.startsWith("service=") && line.endsWith(":HUNG")) hung.add(line.substring(8, line.lastIndexOf(':')));
        }
        m.put("actions", actions);
        m.put("hung", hung);
        /* V5.2: a heartbeat written by the in-application shadow (mode=shadow) is honest about what it does: it watches, the robot of Run_All.bat also restarts. */
        boolean shadow = body.contains("mode=shadow");
        m.put("mode", shadow ? "shadow" : on ? "robot" : "none");
        m.put("hint", on && !hung.isEmpty() ? "DARCL sees " + String.join(", ", hung) + " not answering and restarts it if it stays so."
                : on && shadow ? "DARCL is watching the services (light mode inside the application). Run_All.bat adds automatic restart of a service that stops."
                : on ? "DARCL is watching the services (restarts a service that stops)."
                : hb == null ? "DARCL is not running: start the application with Run_All.bat (or Application_run.bat of an edition) - it starts the robot."
                : "DARCL stopped answering " + (age / 1000) + " s ago - close the windows and start Run_All.bat again.");
        return m;
    }

    Path find() {
        List<Path> where = new ArrayList<>();
        if (home != null && !home.isBlank()) where.add(Path.of(home));
        Path wd = Path.of(System.getProperty("user.dir", "."));
        where.add(wd);
        where.add(wd.resolve("dist").resolve("PDF_Voice_general"));
        Path best = null; long bestT = -1;
        for (Path w : where) {
            Path f = w.resolve("logs").resolve("darcl.heartbeat");
            try { if (Files.isRegularFile(f)) { long t = Files.getLastModifiedTime(f).toMillis(); if (t > bestT) { bestT = t; best = f; } } } catch (IOException ignored) { }
        }
        return best;
    }
}
