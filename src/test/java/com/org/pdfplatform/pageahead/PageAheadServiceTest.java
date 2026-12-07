package com.org.pdfplatform.pageahead;

import org.junit.jupiter.api.Test;

import java.net.ConnectException;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** V5.4.3 - Page-Ahead: joins instead of translating twice, steps aside at once when offline, never keeps a failure, catches untranslated answers. */
class PageAheadServiceTest {

    private static final String STATUS = "{\"engines\":[{\"id\":\"google\",\"configured\":false},{\"id\":\"gtx\",\"configured\":true}]}";

    static final class FakeHub implements PageAheadService.HubPort {
        final AtomicInteger calls = new AtomicInteger();
        volatile boolean down = false;
        volatile boolean echo = false;
        volatile CountDownLatch hold = null;
        volatile String lastEngine = "";

        @Override
        public Reply translate(String text, String source, String target, String engine) throws Exception {
            calls.incrementAndGet();
            lastEngine = engine;
            if (down) { throw new ConnectException("refused"); }
            if (hold != null) { hold.await(5, TimeUnit.SECONDS); }
            String out = echo ? text : "[" + target + "] " + text;
            return new Reply(200, "{\"translation\":\"" + out + "\",\"engine\":\"" + engine + "\"}");
        }

        @Override
        public String status() throws Exception {
            if (down) { throw new ConnectException("refused"); }
            return STATUS;
        }
    }

    private static PageAheadService svc(FakeHub hub, AtomicLong now) { return new PageAheadService(hub, true, 4, 100, 12000, now::get); }

    @Test
    void translatesWithFreeEngineWhenNoKey() {
        FakeHub hub = new FakeHub();
        PageAheadService.Result r = svc(hub, new AtomicLong(1000)).translate("ನಮಸ್ಕಾರ", "kn", "hi").join();
        assertTrue(r.ok());
        assertEquals("[hi] ನಮಸ್ಕಾರ", r.translation());
        assertEquals("gtx", hub.lastEngine);
        assertEquals("ahead-gtx", r.engine());
    }

    @Test
    void aPageFedAheadIsJoinedNotTranslatedTwice() {
        FakeHub hub = new FakeHub();
        hub.hold = new CountDownLatch(1);
        PageAheadService s = svc(hub, new AtomicLong(1000));
        assertEquals(2, s.warm(List.of("page two", "page three"), "kn", "ta"));
        var later = s.translate("page two", "kn", "ta");                     // the child presses Next while page two is still running
        hub.hold.countDown();
        assertTrue(later.join().ok());
        assertEquals("[ta] page two", s.translate("page two", "kn", "ta").join().translation());   // and again: from memory
        assertEquals(2, hub.calls.get());
    }

    @Test
    void stillRunningAnswersPendingWithinTheWait() {
        FakeHub hub = new FakeHub();
        hub.hold = new CountDownLatch(1);
        PageAheadService s = svc(hub, new AtomicLong(1000));
        PageAheadService.Result r = s.translate("slow page", "kn", "fa", 100).join();
        assertFalse(r.ok());
        assertEquals(PageAheadService.PENDING, r.code());
        hub.hold.countDown();
        assertTrue(s.translate("slow page", "kn", "fa").join().ok());       // the same running future finished
    }

    @Test
    void hubDownStepsAsideAtOnceAndComesBackAfterTheCoolDown() {
        FakeHub hub = new FakeHub();
        hub.down = true;
        AtomicLong now = new AtomicLong(1000);
        PageAheadService s = svc(hub, now);
        assertEquals(PageAheadService.OFFLINE, s.translate("one", "kn", "hi").join().code());
        int calls = hub.calls.get();
        assertEquals(PageAheadService.OFFLINE, s.translate("two", "kn", "hi").join().code());   // no new call while cooling down
        assertEquals(calls, hub.calls.get());
        hub.down = false;
        now.addAndGet(31_000);
        assertTrue(s.translate("two", "kn", "hi").join().ok());
    }

    @Test
    void untranslatedAnswerIsRefusedAndNeverKept() {
        FakeHub hub = new FakeHub();
        hub.echo = true;
        PageAheadService s = svc(hub, new AtomicLong(1000));
        PageAheadService.Result r = s.translate("same text back", "en", "es").join();
        assertFalse(r.ok());
        assertEquals("UNTRANSLATED", r.code());
        assertEquals(2, hub.calls.get());                                     // asked once more with source "auto"
        hub.echo = false;
        assertTrue(s.translate("same text back", "en", "es").join().ok());   // the failure was not kept
    }

    @Test
    void sameLanguageOrEmptyIsSkipped() {
        FakeHub hub = new FakeHub();
        PageAheadService s = svc(hub, new AtomicLong(1000));
        assertEquals("SKIPPED", s.translate("x", "kn", "kn").join().code());
        assertEquals("SKIPPED", s.translate("  ", "kn", "hi").join().code());
        assertEquals(0, hub.calls.get());
    }

    @Test
    void edgeVersionIsRead() {
        assertEquals(143, PcCheckController.edgeMajor("143.0.3650.75"));
        assertEquals(-1, PcCheckController.edgeMajor(""));
    }
}
