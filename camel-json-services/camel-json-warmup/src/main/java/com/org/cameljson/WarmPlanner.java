/* V5.0.2 - NEW separate Camel microservice: the model warm-up scheduler. */
package com.org.cameljson;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.LongSupplier;

/**
 * The decision, with no Spring and no Camel in it (so it is easy to test and to debug). The page reports what it knows (models on this PC, models loaded in
 * Edge now, the languages the child used lately, whether it is busy) and the machine's load comes from {@link SystemProbe}; the answer is ONE language to load now,
 * or "wait" with the reason. The page loads only a model that is already on this PC - a download needs a click and is never done here.
 * Rules: never while the page is busy (playing, analysing, translating); never when Edge already holds {@code maxLoaded} models (the one being read must not be
 * pushed out); never when the PC is busy or short of memory; at least {@code gapMs} between two loads; a model that failed is left alone for {@code backoffMs}.
 */
public final class WarmPlanner {
    private final LongSupplier clock;
    private final List<String> order;
    private final int maxLoaded;
    private final long gapMs, backoffMs, inFlightMs;
    private final double maxCpu;
    private final long minFreeMb;
    private long lastLoadAt = Long.MIN_VALUE / 2;
    private String inFlight;
    private long inFlightSince;
    private final Map<String, Long> blockedUntil = new HashMap<>();
    private final Map<String, Integer> failures = new HashMap<>();
    private final Set<String> warmedThisRun = new LinkedHashSet<>();
    private long loads, waits;

    public WarmPlanner(LongSupplier clock, List<String> order, int maxLoaded, long gapMs, long backoffMs, double maxCpu, long minFreeMb) {
        this.clock = clock;
        this.order = List.copyOf(order);
        this.maxLoaded = Math.max(1, maxLoaded);
        this.gapMs = Math.max(0, gapMs);
        this.backoffMs = Math.max(0, backoffMs);
        this.inFlightMs = 90_000;
        this.maxCpu = maxCpu;
        this.minFreeMb = minFreeMb;
    }

    public synchronized Map<String, Object> next(List<String> ready, List<String> loaded, List<String> recent, boolean busy, SystemProbe.Snapshot sys) {
        long now = clock.getAsLong();
        if (inFlight != null && now - inFlightSince > inFlightMs) { failed(inFlight, now); inFlight = null; }
        if (busy) return wait("busy", 5_000, sys);
        if (inFlight != null) return wait("loading-" + inFlight, 5_000, sys);
        if (loaded.size() >= maxLoaded) return wait("enough-loaded", 30_000, sys);
        if (sys.cpu() >= 0 && sys.cpu() > maxCpu) return wait("pc-busy", 10_000, sys);
        if (sys.freeMb() >= 0 && sys.freeMb() < minFreeMb) return wait("low-memory", 30_000, sys);
        long since = now - lastLoadAt;
        if (since < gapMs) return wait("pacing", gapMs - since, sys);
        List<String> candidates = new ArrayList<>();
        for (int i = recent.size() - 1; i >= 0; i--) if (!candidates.contains(recent.get(i))) candidates.add(recent.get(i));   // the language used last comes first
        for (String c : order) if (!candidates.contains(c)) candidates.add(c);
        for (String c : candidates) {
            if (!ready.contains(c) || loaded.contains(c) || warmedThisRun.contains(c)) continue;
            if (blockedUntil.getOrDefault(c, 0L) > now) continue;
            inFlight = c; inFlightSince = now; lastLoadAt = now; warmedThisRun.add(c); loads++;
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("action", "load");
            m.put("lang", c);
            m.put("system", system(sys));
            return m;
        }
        return wait("nothing-to-do", 60_000, sys);
    }

    /** the page says how the load went */
    public synchronized void report(String lang, boolean ok) {
        long now = clock.getAsLong();
        if (lang == null) return;
        if (lang.equals(inFlight)) inFlight = null;
        if (ok) { failures.remove(lang); blockedUntil.remove(lang); } else failed(lang, now);
    }

    private void failed(String lang, long now) {
        int n = failures.merge(lang, 1, Integer::sum);
        blockedUntil.put(lang, now + backoffMs * Math.min(n, 3));        // 10 min, then 20, then 30
        warmedThisRun.remove(lang);
    }

    public synchronized Map<String, Object> status() {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("loadsAdvised", loads);
        m.put("waits", waits);
        m.put("inFlight", inFlight == null ? "" : inFlight);
        m.put("warmedThisRun", new ArrayList<>(warmedThisRun));
        m.put("failures", new LinkedHashMap<>(failures));
        m.put("order", order);
        m.put("maxLoaded", maxLoaded);
        return m;
    }

    private Map<String, Object> wait(String why, long afterMs, SystemProbe.Snapshot sys) {
        waits++;
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("action", "wait");
        m.put("reason", why);
        m.put("afterMs", Math.max(1000, afterMs));
        m.put("system", system(sys));
        return m;
    }

    private static Map<String, Object> system(SystemProbe.Snapshot s) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("cpu", s.cpu() < 0 ? null : Math.round(s.cpu() * 100) / 100.0);
        m.put("freeMb", s.freeMb() < 0 ? null : s.freeMb());
        m.put("darcl", s.darclOn());
        return m;
    }
}
