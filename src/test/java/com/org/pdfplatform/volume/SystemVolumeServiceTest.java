package com.org.pdfplatform.volume;

import org.junit.jupiter.api.Test;

import java.util.Map;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class SystemVolumeServiceTest {

    static final class Fake implements VolumeBackend {
        volatile int level = 40; volatile boolean muted; volatile boolean fail; final AtomicInteger sets = new AtomicInteger();
        public boolean supported() { return true; }
        public int level() throws Exception { if (fail) { throw new Exception("no sound device"); } return level; }
        public boolean muted() { return muted; }
        public void setLevel(int p) throws Exception { if (fail) { throw new Exception("no sound device"); } level = p; sets.incrementAndGet(); }
        public void setMuted(boolean m) { muted = m; }
    }

    private static Map<String, Object> get(java.util.concurrent.CompletableFuture<Map<String, Object>> f) throws Exception { return f.get(5, TimeUnit.SECONDS); }

    @Test
    void readsAndSetsTheLevel() throws Exception {
        Fake f = new Fake();
        SystemVolumeService s = new SystemVolumeService(f);
        assertEquals(40, get(s.read()).get("level"));
        Map<String, Object> after = get(s.apply(75, null));
        assertEquals(75, after.get("level"));
        assertEquals(true, after.get("supported"));
        assertEquals(75, f.level);
        s.stop();
    }

    @Test
    void clampsAndMutes() throws Exception {
        Fake f = new Fake();
        SystemVolumeService s = new SystemVolumeService(f);
        assertEquals(100, get(s.apply(250, null)).get("level"));
        assertEquals(0, get(s.apply(-9, null)).get("level"));
        assertEquals(true, get(s.apply(null, true)).get("muted"));
        assertEquals(false, get(s.apply(null, false)).get("muted"));
        s.stop();
    }

    @Test
    void aDraggedBarSendsManyValuesButTheNewestWins() throws Exception {
        Fake f = new Fake();
        SystemVolumeService s = new SystemVolumeService(f);
        java.util.concurrent.CompletableFuture<Map<String, Object>> last = null;
        for (int v = 1; v <= 60; v++) { last = s.apply(v, null); }
        assertEquals(60, get(last).get("level"));
        assertEquals(60, f.level);
        assertTrue(f.sets.get() <= 60);
        s.stop();
    }

    @Test
    void aMachineWithoutSoundSaysSoInsteadOfFailing() throws Exception {
        SystemVolumeService s = new SystemVolumeService(false);
        Map<String, Object> m = get(s.apply(50, null));
        assertEquals(false, m.get("supported"));
        s.stop();
    }

    @Test
    void aBrokenSoundSystemIsReportedAndRecovers() throws Exception {
        Fake f = new Fake();
        SystemVolumeService s = new SystemVolumeService(f);
        f.fail = true;
        Map<String, Object> bad = get(s.apply(30, null));
        assertEquals(false, bad.get("supported"));
        assertTrue(bad.containsKey("problem"));
        assertTrue(s.broken());
        f.fail = false;
        assertEquals(30, get(s.apply(30, null)).get("level"));
        assertFalse(s.broken());
        s.stop();
    }

    @Test
    void onlyThisPcMayChangeTheVolume() {
        assertTrue(SystemVolumeController.local("127.0.0.1"));
        assertTrue(SystemVolumeController.local("0:0:0:0:0:0:0:1"));
        assertFalse(SystemVolumeController.local("203.0.113.9"));
        assertFalse(SystemVolumeController.local(null));
    }
}
