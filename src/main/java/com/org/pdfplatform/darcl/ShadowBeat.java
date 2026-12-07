package com.org.pdfplatform.darcl;

import java.util.List;

/**
 * V5.2 - NEW (pure logic, no Spring, easy to test). When does the in-application "shadow" DARCL write the heartbeat itself, and what does it write?
 * Why: Application_run.bat starts the services but not robot.jar, so the chip said "DARCL Off" for ever although its job (watching the services) was never enjoyed.
 * The shadow takes over only while NO real robot is beating, and steps back the moment the real robot (Run_All.bat) writes a fresh heartbeat of its own.
 */
final class ShadowBeat {

    /** A heartbeat younger than this is "fresh" (the same 20 s the status answer uses). */
    static final long FRESH_MS = 20_000;

    private ShadowBeat() { }

    /**
     * @param ageMs   age of the existing heartbeat file, or -1 when there is none
     * @param body    its text ("" when none)
     * @return true = the shadow writes now; false = a real robot is beating, stay silent
     */
    static boolean shouldWrite(long ageMs, String body) {
        if (ageMs < 0) {
            return true;                                              // no heartbeat at all
        }
        boolean ours = body != null && body.contains("mode=shadow");
        if (ours) {
            return true;                                              // our own earlier beat: refresh it
        }
        return ageMs >= FRESH_MS;                                     // a robot's beat that went stale: the robot is gone, take over
    }

    /** One line per service: name:port:UP|DOWN (the same shape the robot writes). */
    static String body(long pid, String time, List<String> services, List<Boolean> up) {
        StringBuilder b = new StringBuilder("robot=DARCL\nmode=shadow\npid=").append(pid).append("\ntime=").append(time).append('\n');
        for (int i = 0; i < services.size(); i++) {
            b.append("service=").append(services.get(i)).append(':').append(i < up.size() && up.get(i) ? "UP" : "DOWN").append('\n');
        }
        return b.toString();
    }

    /** "games-service:8095,pdf-voice:8089,camel-json-lane:8102?" -> ["games-service:8095", "pdf-voice:8089", "camel-json-lane:8102"] (the "?" marks an optional service). */
    static List<String> parseServices(String line) {
        java.util.ArrayList<String> out = new java.util.ArrayList<>();
        if (line == null) {
            return out;
        }
        for (String s : line.split(",")) {
            String t = s.strip().replace("?", "");
            if (t.matches("[A-Za-z0-9._-]+:\\d{2,5}")) {
                out.add(t);
            }
        }
        return out;
    }
}
