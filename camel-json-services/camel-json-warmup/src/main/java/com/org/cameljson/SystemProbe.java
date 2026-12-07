/* V5.0.2 - NEW separate Camel microservice: the model warm-up scheduler. */
package com.org.cameljson;

import java.lang.management.ManagementFactory;
import java.nio.file.Files;
import java.nio.file.Path;

/** How busy is this PC right now (CPU and free memory), and is DARCL (the robot) writing its heartbeat. Refreshed every 5 s by the Camel timer route. */
public final class SystemProbe {
    public record Snapshot(double cpu, long freeMb, boolean darclOn) { }

    private volatile Snapshot last = new Snapshot(-1, -1, false);
    private final Path heartbeat;

    public SystemProbe(Path heartbeat) { this.heartbeat = heartbeat; }

    public Snapshot last() { return last; }

    public void refresh() {
        double cpu = -1;
        long free = -1;
        try {
            if (ManagementFactory.getOperatingSystemMXBean() instanceof com.sun.management.OperatingSystemMXBean os) {
                cpu = os.getCpuLoad();                                   // 0..1 for the whole PC, negative while unknown
                free = os.getFreeMemorySize() / 1048576L;
            }
        } catch (Throwable ignored) {
            // not available on this JVM: "unknown" is treated as fine by the planner
        }
        boolean on = false;
        try { on = heartbeat != null && Files.isRegularFile(heartbeat) && System.currentTimeMillis() - Files.getLastModifiedTime(heartbeat).toMillis() < 20_000; } catch (Exception ignored) { /* off */ }
        last = new Snapshot(cpu, free, on);
    }
}
