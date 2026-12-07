package com.org.pdfplatform.volume;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import jakarta.annotation.PreDestroy;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * V5.3.1 - NEW (its own service, its own endpoint {@code /api/v1/volume}; nothing existing was folded into it).
 * Why: the volume bar of the page only scaled the NEXT spoken sentence through the browser, and the Microsoft Edge online "Natural" voices ignore that
 * setting - so the bar looked dead. This service sets the real sound level of the PC.
 * Non-blocking by design (the DARCL robot way): every call returns a CompletableFuture and runs on ONE dedicated worker thread, so the web threads and the
 * 8089 page never wait for the sound system. While a move is being applied, newer slider positions REPLACE the waiting one (latest wins) - dragging the bar
 * sends dozens of values but only the ones that matter reach Windows.
 */
@Service
public class SystemVolumeService {

    private final VolumeBackend backend;
    private final ExecutorService worker = Executors.newSingleThreadExecutor(r -> {
        Thread t = new Thread(r, "system-volume");
        t.setDaemon(true);
        return t;
    });
    /** -1 = nothing waiting. The newest requested level; written by web threads, taken by the worker. */
    private final AtomicInteger waitingLevel = new AtomicInteger(-1);
    private volatile boolean broken;

    @org.springframework.beans.factory.annotation.Autowired
    public SystemVolumeService(@Value("${volume.system.enabled:true}") boolean enabled) {
        this(enabled ? pick() : new Unsupported());
    }

    /** Tests give a fake backend. */
    public SystemVolumeService(VolumeBackend backend) { this.backend = backend; }

    private static VolumeBackend pick() {
        if (WindowsVolumeBackend.isWindows()) { return new WindowsVolumeBackend(); }
        if (MacVolumeBackend.isMac()) { return new MacVolumeBackend(); }
        return new Unsupported();
    }

    /** Current level / mute. */
    public CompletableFuture<Map<String, Object>> read() {
        if (!backend.supported()) { return CompletableFuture.completedFuture(state(false, 0, false, null)); }
        return CompletableFuture.supplyAsync(this::snapshot, worker);
    }

    /** Sets the level and / or mute (either may be null). */
    public CompletableFuture<Map<String, Object>> apply(Integer level, Boolean muted) {
        if (!backend.supported()) { return CompletableFuture.completedFuture(state(false, 0, false, null)); }
        if (level != null) { waitingLevel.set(clamp(level)); }
        return CompletableFuture.supplyAsync(() -> {
            try {
                int want = waitingLevel.getAndSet(-1);                 // an older call may already have applied the newest value
                if (want >= 0) { backend.setLevel(want); }
                if (muted != null) { backend.setMuted(muted); }
                broken = false;
                return snapshot();
            } catch (Exception e) {
                broken = true;
                return state(false, 0, false, e.getMessage());
            }
        }, worker);
    }

    private Map<String, Object> snapshot() {
        try {
            return state(true, backend.level(), backend.muted(), null);
        } catch (Exception e) {
            broken = true;
            return state(false, 0, false, e.getMessage());
        }
    }

    static int clamp(int v) { return Math.max(0, Math.min(100, v)); }

    static Map<String, Object> state(boolean supported, int level, boolean muted, String problem) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("supported", supported);
        m.put("level", level);
        m.put("muted", muted);
        if (problem != null) { m.put("problem", problem); }
        return m;
    }

    boolean broken() { return broken; }

    @PreDestroy
    void stop() {
        worker.shutdownNow();
        backend.close();
    }

    private static final class Unsupported implements VolumeBackend {
        @Override public boolean supported() { return false; }
        @Override public int level() { return 0; }
        @Override public boolean muted() { return false; }
        @Override public void setLevel(int percent) { }
        @Override public void setMuted(boolean muted) { }
    }
}
