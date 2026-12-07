package com.org.pdfplatform.prewarm;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.org.pdfplatform.model.DocumentAnalysisModel;
import com.org.pdfplatform.model.PageModel;
import com.org.pdfplatform.model.TextBlockModel;
import com.org.pdfplatform.service.DocumentIntelligenceService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.FileTime;
import java.time.Duration;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class PrewarmServiceTest {

    @TempDir Path tmp;

    /** A language hub that answers at once ("<lang>:" + text), counting the calls in flight. */
    static class FakeHub extends HubClient {
        final Optional<String> engine;
        final AtomicInteger inFlight = new AtomicInteger(), peak = new AtomicInteger();
        final ConcurrentLinkedQueue<String> calls = new ConcurrentLinkedQueue<>();
        boolean fail;

        FakeHub(Optional<String> engine) {
            super("http://localhost:1/none", Duration.ofSeconds(1));
            this.engine = engine;
        }

        @Override public boolean up() { return true; }
        @Override public Optional<String> onlineEngine() { return engine; }
        @Override public Answer translate(String text, String source, String target, String eng) {
            int n = inFlight.incrementAndGet();
            peak.accumulateAndGet(n, Math::max);
            try {
                Thread.sleep(50);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
            inFlight.decrementAndGet();
            calls.add(target + ":" + text);
            return fail ? Answer.fail("KEY_INVALID", "refused") : new Answer(true, target + ":" + text, eng, null, null);
        }
    }

    static DocumentAnalysisModel doc() {
        List<PageModel> pages = List.of(
                new PageModel(1, false, List.of(TextBlockModel.imageOnly())),      // a cover picture: skipped
                new PageModel(2, true, List.of(TextBlockModel.text("Foreword ........ 3"))),
                new PageModel(3, true, List.of(TextBlockModel.text("Chapter one"))),
                new PageModel(4, true, List.of(TextBlockModel.text("Chapter two"))));
        return new DocumentAnalysisModel("d1", "book.pdf", 4, 3, "en", false, 100, pages, List.of());
    }

    PrewarmService service(FakeHub hub, PrewarmStore store, boolean downloads) {
        DocumentIntelligenceService reader = mock(DocumentIntelligenceService.class);
        when(reader.analyzeFirst(any(), any(), anyInt())).thenReturn(doc());
        PrewarmService.Settings cfg = new PrewarmService.Settings(true, 2, 2, 2, downloads, tmp.resolve("Downloads"), 10, 150L * 1024 * 1024,
                Duration.ofSeconds(5), "kn");
        return new PrewarmService(reader, store, hub, cfg);
    }

    @Test
    void firstTwoReadablePagesInTheLastTwoLanguagesInParallel() throws Exception {
        PrewarmStore store = new PrewarmStore(tmp.resolve("store"));
        store.rememberDocument(PrewarmStoreTest.sample(), "book.pdf");
        store.rememberLanguage("kn");
        store.rememberLanguage("ta");                                       // ta is the newest
        FakeHub hub = new FakeHub(Optional.of("google"));
        try (PrewarmService s = service(hub, store, false)) {
            PrewarmService.Report r = s.run("test").get(10, TimeUnit.SECONDS);
            assertEquals("READY", r.state(), r.message());
            assertEquals(4, r.pagesNew());                                  // pages 1 and 2 (index) x ta, kn
            assertEquals(List.of("ta", "kn"), r.languages());
            String fp = "d30eb241f95e7c37c033251a-300000";
            assertEquals("ta:Foreword ... 3", store.pages(fp, "ta").get(1).text());   // dot leaders shortened, page index as in the reader
            assertEquals("kn:Chapter one", store.pages(fp, "kn").get(2).text());
            assertNull(store.pages(fp, "ta").get(0));                       // the picture page is not translated
            assertTrue(hub.peak.get() >= 2, "translations run at the same time");
            assertTrue(hub.peak.get() <= 2, "never more than `parallel` at once");

            // a second run translates nothing again
            hub.calls.clear();
            PrewarmService.Report again = s.run("test2").get(10, TimeUnit.SECONDS);
            assertEquals("READY", again.state());
            assertEquals(0, again.pagesNew());
            assertTrue(hub.calls.isEmpty());
        }
    }

    @Test
    void noKeySaysSoPlainly() throws Exception {
        PrewarmStore store = new PrewarmStore(tmp.resolve("store"));
        store.rememberDocument(PrewarmStoreTest.sample(), "book.pdf");
        try (PrewarmService s = service(new FakeHub(Optional.empty()), store, false)) {
            PrewarmService.Report r = s.run("test").get(10, TimeUnit.SECONDS);
            assertEquals("NO_KEY", r.state());
            assertTrue(r.message().contains("GOOGLE_API_KEY"));
        }
    }

    @Test
    void refusedKeyIsReported() throws Exception {
        PrewarmStore store = new PrewarmStore(tmp.resolve("store"));
        store.rememberDocument(PrewarmStoreTest.sample(), "book.pdf");
        FakeHub hub = new FakeHub(Optional.of("google"));
        hub.fail = true;
        try (PrewarmService s = service(hub, store, false)) {
            PrewarmService.Report r = s.run("test").get(10, TimeUnit.SECONDS);
            assertEquals("ENGINE_FAILED", r.state());
            assertTrue(r.message().contains("KEY_INVALID"), r.message());
        }
    }

    @Test
    void withoutALastFileTheHeaviestRecentPdfInDownloadsIsUsed() throws Exception {
        Path dl = Files.createDirectories(tmp.resolve("Downloads"));
        Files.write(dl.resolve("small.pdf"), new byte[1000]);
        Files.write(dl.resolve("heavy.pdf"), new byte[50_000]);
        Files.write(dl.resolve("notes.txt"), new byte[90_000]);              // not a PDF
        Files.write(dl.resolve("old-huge.pdf"), new byte[80_000]);
        Files.setLastModifiedTime(dl.resolve("old-huge.pdf"), FileTime.fromMillis(1000));
        assertEquals("old-huge.pdf", PrewarmService.heaviestRecentPdf(dl, 10, 1_000_000).orElseThrow().getFileName().toString());
        assertEquals("heavy.pdf", PrewarmService.heaviestRecentPdf(dl, 2, 1_000_000).orElseThrow().getFileName().toString());   // only the 2 newest count
        assertEquals("small.pdf", PrewarmService.heaviestRecentPdf(dl, 2, 10_000).orElseThrow().getFileName().toString());      // size cap

        PrewarmStore store = new PrewarmStore(tmp.resolve("store"));
        try (PrewarmService s = service(new FakeHub(Optional.of("google")), store, true)) {
            PrewarmService.Report r = s.run("test").get(10, TimeUnit.SECONDS);
            assertEquals("downloads", r.source());
            assertEquals("old-huge.pdf", r.fileName());
            assertEquals(List.of("kn"), r.languages());                     // nothing chosen yet: Kannada
        }
    }

    @Test
    void hubStatusPicksGoogleFirst() throws Exception {
        ObjectMapper m = new ObjectMapper();
        assertEquals(Optional.of("google"), HubClient.pick(m.readTree("{\"engines\":[{\"id\":\"sarvam\",\"configured\":true},{\"id\":\"google\",\"configured\":true}]}")));
        assertEquals(Optional.of("azure"), HubClient.pick(m.readTree("{\"engines\":[{\"id\":\"google\",\"configured\":false},{\"id\":\"azure\",\"configured\":true}]}")));
        assertEquals(Optional.empty(), HubClient.pick(m.readTree("{\"engines\":[{\"id\":\"ollama\",\"configured\":true}]}")));
    }
}
