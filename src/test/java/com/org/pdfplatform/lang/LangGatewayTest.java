package com.org.pdfplatform.lang;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.org.pdfplatform.jobs.JobProgress;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;

class LangGatewayTest {

    private HttpServer server;
    private String base;
    private final List<String> requests = new CopyOnWriteArrayList<>();
    private final AtomicInteger active = new AtomicInteger(), peak = new AtomicInteger();
    private volatile int ocrStatus = 200;

    @BeforeEach
    void start() throws IOException {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.setExecutor(java.util.concurrent.Executors.newVirtualThreadPerTaskExecutor());
        server.createContext("/api/v1/lang", ex -> {
            int now = active.incrementAndGet(); peak.accumulateAndGet(now, Math::max);
            try {
                byte[] in = ex.getRequestBody().readAllBytes();
                requests.add(ex.getRequestURI() + " (" + in.length + " bytes, " + ex.getRequestHeaders().getFirst("Content-Type") + ")");
                String path = ex.getRequestURI().getPath();
                String out; int status = 200;
                if (path.endsWith("/status")) out = "{\"service\":\"language-service\",\"ocr\":{\"available\":true}}";
                else if (path.endsWith("/ocr")) {
                    Thread.sleep(40);
                    if (ocrStatus != 200) { status = ocrStatus; out = "{\"code\":\"OCR_LANGUAGE_MISSING\",\"error\":\"The Tesseract language data for 'kan' is not installed\",\"userGuidance\":\"Install tesseract-ocr-kan\"}"; }
                    else out = "{\"text\":\"page text " + in.length + "\",\"lang\":\"kan\",\"millis\":12,\"characters\":10,\"dictionaryHitRate\":0.93}";
                } else if (path.endsWith("/spell")) out = "{\"lang\":\"kn\",\"misspelled\":1,\"issues\":[]}";
                else { status = 404; out = "{}"; }
                byte[] b = out.getBytes(StandardCharsets.UTF_8);
                ex.getResponseHeaders().add("Content-Type", "application/json");
                ex.sendResponseHeaders(status, b.length); ex.getResponseBody().write(b);
            } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
            finally { active.decrementAndGet(); ex.close(); }
        });
        server.start();
        base = "http://127.0.0.1:" + server.getAddress().getPort() + "/api/v1/lang";
    }

    @AfterEach
    void stop() { server.stop(0); }

    @Test
    void ocrSendsTheImageAsBytesWithTheLanguageInTheQuery() {
        LanguageGateway g = new LanguageGateway(base, 10000);
        JsonNode r = g.ocr(new byte[]{1, 2, 3, 4, 5}, "kan+eng", 3);
        assertEquals("page text 5", r.get("text").asText());
        assertEquals(0.93, r.get("dictionaryHitRate").asDouble(), 0.0001);
        assertTrue(requests.get(0).startsWith("/api/v1/lang/ocr?lang=kan%2Beng&psm=3 (5 bytes, application/octet-stream"), requests.get(0));
        assertEquals("language-service", g.status().get("service").asText());
        assertEquals("kn", g.post("/spell", Map.of("lang", "kn", "text", "x")).get("lang").asText());
    }

    @Test
    void aServiceErrorKeepsItsCodeAndGuidance() {
        ocrStatus = 422;
        LangServiceException e = assertThrows(LangServiceException.class, () -> new LanguageGateway(base, 10000).ocr(new byte[8], "kan", 3));
        assertEquals("OCR_LANGUAGE_MISSING", e.getCode()); assertEquals(422, e.getStatus()); assertEquals("Install tesseract-ocr-kan", e.getGuidance());
    }

    @Test
    void aServiceThatIsNotRunningIsExplainedNotAStackTrace() {
        LangServiceException e = assertThrows(LangServiceException.class, () -> new LanguageGateway("http://127.0.0.1:1/api/v1/lang", 3000).status());
        assertEquals("LANG_SERVICE_OFFLINE", e.getCode()); assertEquals(503, e.getStatus());
        assertTrue(e.getGuidance().contains("language-service"));
        assertEquals("LANG_SERVICE_OFFLINE", LangGuide.of(e.getCode(), e.getMessage(), e.getGuidance()).get("code"));
        assertFalse(((List<?>) LangGuide.of("LANG_SERVICE_OFFLINE", "m", "g").get("steps")).isEmpty());
    }

    @Test
    void theBackgroundJobReadsEveryPageInParallelGroupsAndReportsEachOne() throws Exception {
        LanguageGateway g = new LanguageGateway(base, 10000);
        PageImages fake = (pdf, idx, dpi) -> { if (idx == 6) throw new IOException("page does not exist"); return new byte[idx + 10]; };
        OcrDocJobWorker w = new OcrDocJobWorker(g, fake, 3);
        byte[] job = OcrDocJobWorker.pack("{\"lang\":\"kan\",\"dpi\":200,\"pages\":[1,2,3,4,5,7]}", "%PDF-fake".getBytes(StandardCharsets.UTF_8));
        List<Object> seen = new CopyOnWriteArrayList<>();
        JobProgress jp = (JobProgress) w.run("ocr-x.pdf", job, seen::add);
        assertSame(jp, seen.get(0), "the progress object is published before the first page is done");
        assertEquals(6, jp.done());
        Map<String, Object> all = jp.slice(0);
        assertEquals(6, all.get("total")); assertEquals(1, all.get("failed"));
        List<?> items = (List<?>) all.get("items");
        assertEquals("page text 10", ((Map<?, ?>) items.get(0)).get("text"));
        Map<?, ?> bad = (Map<?, ?>) items.get(5);
        assertEquals(7, bad.get("page")); assertEquals(false, bad.get("ok")); assertEquals("OCR_BAD_PAGE", bad.get("code"));
        assertTrue(peak.get() >= 2 && peak.get() <= 3, "OCR calls overlapped but stayed within the group size: " + peak.get());
        assertEquals(2, ((List<?>) jp.slice(4).get("items")).size(), "polling since=4 only returns what the page has not seen");
    }

    @Test
    void aFailingLanguageServiceMakesEachPageFailNotTheWholeJob() throws Exception {
        ocrStatus = 503;
        OcrDocJobWorker w = new OcrDocJobWorker(new LanguageGateway(base, 10000), (pdf, i, d) -> new byte[20], 2);
        JobProgress jp = (JobProgress) w.run("x", OcrDocJobWorker.pack("{\"lang\":\"kan\",\"pages\":[1,2]}", new byte[9]), o -> { });
        assertEquals(2, jp.slice(0).get("failed"));
        assertEquals("OCR_LANGUAGE_MISSING", ((Map<?, ?>) ((List<?>) jp.slice(0).get("items")).get(0)).get("code"));
        assertThrows(LangServiceException.class, () -> w.run("x", new byte[]{1, 2, 3}, o -> { }), "a file without a header is refused");
    }

    @Test
    void packAndHeaderRoundTrip() {
        byte[] pdf = {37, 80, 68, 70, 10, 10, 0, 1};
        byte[] packed = OcrDocJobWorker.pack("{\"a\":1}", pdf);
        int nl = 0; while (packed[nl] != '\n') nl++;
        assertEquals("{\"a\":1}", new String(packed, 0, nl, StandardCharsets.UTF_8));
        assertArrayEquals(pdf, java.util.Arrays.copyOfRange(packed, nl + 1, packed.length), "PDF bytes (which contain line breaks) are untouched");
    }
}
