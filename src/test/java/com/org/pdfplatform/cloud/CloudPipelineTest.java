package com.org.pdfplatform.cloud;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.org.pdfplatform.jobs.JobError;
import com.org.pdfplatform.jobs.JobMessage;
import com.org.pdfplatform.jobs.JobProgress;
import com.org.pdfplatform.jobs.JobQueue;
import com.org.pdfplatform.jobs.JobRecord;
import com.org.pdfplatform.jobs.JobService;
import com.org.pdfplatform.jobs.JobStatus;
import com.org.pdfplatform.jobs.JobStore;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletionException;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;

/** The cloud engines against a fake local server: request shapes, order, bounded parallelism, retries, key errors, per-page failures, the background job. */
class CloudPipelineTest {

    private final ObjectMapper om = new ObjectMapper();
    private HttpServer server;
    private String base;
    private final List<JsonNode> bodies = new CopyOnWriteArrayList<>();
    private final Map<String, String> lastHeaders = new ConcurrentHashMap<>();
    private final AtomicInteger calls = new AtomicInteger(), active = new AtomicInteger(), maxActive = new AtomicInteger();
    private volatile int failFirst = 0;        // answer this many calls with HTTP 429 first
    private volatile int sleepMs = 0;

    @BeforeEach
    void start() throws IOException {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.setExecutor(java.util.concurrent.Executors.newVirtualThreadPerTaskExecutor());
        server.createContext("/", ex -> {
            int n = calls.incrementAndGet();
            int now = active.incrementAndGet();
            maxActive.accumulateAndGet(now, Math::max);
            try {
                byte[] in = ex.getRequestBody().readAllBytes();
                JsonNode body = om.readTree(in);
                bodies.add(body);
                ex.getRequestHeaders().forEach((k, v) -> lastHeaders.put(k.toLowerCase(), v.get(0)));
                lastHeaders.put("path", ex.getRequestURI().toString());
                if (sleepMs > 0) {
                    try { Thread.sleep(sleepMs); } catch (InterruptedException ignored) { Thread.currentThread().interrupt(); }
                }
                int status = 200;
                String out;
                String path = ex.getRequestURI().getPath();
                if (n <= failFirst) {
                    status = 429;
                    out = "{\"error\":\"slow down\"}";
                    ex.getResponseHeaders().add("Retry-After", "0");
                } else if (path.equals("/translate") && ex.getRequestURI().getQuery() != null && ex.getRequestURI().getQuery().contains("api-version")) {
                    // Azure: array in, array out
                    StringBuilder sb = new StringBuilder("[");
                    boolean bad = false;
                    for (int i = 0; i < body.size(); i++) {
                        String t = body.get(i).path("Text").asText();
                        bad |= t.contains("BAD");
                        sb.append(i > 0 ? "," : "").append("{\"translations\":[{\"text\":").append(om.writeValueAsString("kn:" + t)).append(",\"to\":\"kn\"}]}");
                    }
                    out = sb.append("]").toString();
                    if (bad) { status = 400; out = "{\"error\":{\"code\":400000,\"message\":\"bad text\"}}"; }
                } else if (path.equals("/translate")) {
                    String t = body.path("input").asText();
                    if (t.contains("UNAUTH")) { status = 401; out = "{\"error\":\"key\"}"; }
                    else if (t.contains("BAD")) { status = 400; out = "{\"error\":\"bad\"}"; }
                    else {
                        if (t.contains("slowfirst")) { try { Thread.sleep(150); } catch (InterruptedException ignored) { Thread.currentThread().interrupt(); } }
                        out = "{\"request_id\":\"r\",\"translated_text\":" + om.writeValueAsString("S:" + t) + "}";
                    }
                } else if (path.equals("/text-to-speech")) {
                    out = "{\"request_id\":\"r\",\"audios\":[\"" + Base64.getEncoder().encodeToString("RIFFwav".getBytes(StandardCharsets.UTF_8)) + "\"]}";
                } else {
                    status = 404;
                    out = "{}";
                }
                byte[] b = out.getBytes(StandardCharsets.UTF_8);
                ex.getResponseHeaders().add("Content-Type", "application/json");
                ex.sendResponseHeaders(status, b.length);
                ex.getResponseBody().write(b);
            } finally {
                active.decrementAndGet();
                ex.close();
            }
        });
        server.start();
        base = "http://127.0.0.1:" + server.getAddress().getPort();
    }

    @AfterEach
    void stop() { server.stop(0); }

    private CloudHttp http() { return new CloudHttp(3, 1, 10_000); }

    private CloudPipeline pipeline(String azureKey, String sarvamKey, int parallel) {
        CloudHttp h = http();
        AzureTranslator az = new AzureTranslator(h, azureKey, "centralindia", base);
        SarvamClient sv = new SarvamClient(h, sarvamKey, base, "sarvam-translate:v1", "bulbul:v3", "priya", "priya,shubh");
        return new CloudPipeline(az, sv, parallel, 60000);
    }

    private static <T> T get(java.util.concurrent.CompletableFuture<T> f) {
        try { return f.join(); } catch (CompletionException e) { throw e.getCause() instanceof RuntimeException r ? r : e; }
    }

    @Test
    void splitterKeepsEverythingInOrderAndWithinTheLimit() {
        String text = "One sentence here. ".repeat(60) + "\n\nSecond paragraph.\n" + "x".repeat(2500);
        List<String> parts = TextSplitter.split(text, 400);
        assertTrue(parts.stream().allMatch(p -> p.length() <= 400));
        String joined = String.join(" ", parts).replaceAll("\\s+", "");
        assertEquals(text.replaceAll("\\s+", ""), joined);
        assertTrue(TextSplitter.split("  ", 100).isEmpty());
    }

    @Test
    void azureBatchesRespectTheElementAndCharacterLimits() {
        List<String> many = new ArrayList<>();
        for (int i = 0; i < 250; i++) many.add("a");
        List<List<String>> b = AzureTranslator.batches(many);
        assertEquals(3, b.size());
        assertTrue(b.stream().allMatch(x -> x.size() <= AzureTranslator.MAX_ELEMENTS));
        List<String> big = List.of("x".repeat(15000), "y".repeat(15000), "z");
        assertEquals(2, AzureTranslator.batches(big).size());
    }

    @Test
    void azureSendsOneBatchedRequestWithKeyRegionAndLanguages() {
        CloudPipeline p = pipeline("AZKEY", "", 4);
        CloudPipeline.Translation t = get(p.translateAsync("azure", "Hello there.\n\nSecond line.", "kn", "en"));
        assertEquals(1, calls.get(), "a whole page is ONE request");
        assertEquals("AZKEY", lastHeaders.get("ocp-apim-subscription-key"));
        assertEquals("centralindia", lastHeaders.get("ocp-apim-subscription-region"));
        assertTrue(lastHeaders.get("path").contains("to=kn") && lastHeaders.get("path").contains("from=en"));
        assertTrue(t.text().contains("kn:"));
        assertEquals("azure", t.engine());
    }

    @Test
    void sarvamPiecesRunInParallelButComeBackInOrder() {
        sleepMs = 60;
        CloudPipeline p = pipeline("", "SVKEY", 3);
        String text = ("slowfirst " + "A".repeat(1700) + "\n\n") + "B".repeat(1700) + "\n\n" + "C".repeat(1700) + "\n\n" + "D".repeat(1700);
        CloudPipeline.Translation t = get(p.translateAsync("sarvam", text, "ta", "en"));
        assertEquals(4, t.pieces());
        String[] parts = t.text().split("\n\n");
        assertTrue(parts[0].startsWith("S:slowfirst") && parts[1].startsWith("S:B") && parts[2].startsWith("S:C") && parts[3].startsWith("S:D"), "order kept");
        assertEquals("SVKEY", lastHeaders.get("api-subscription-key"));
        JsonNode first = bodies.get(0);
        assertEquals("ta-IN", first.path("target_language_code").asText());
        assertEquals("sarvam-translate:v1", first.path("model").asText());
        assertEquals("en-IN", first.path("source_language_code").asText());
        assertTrue(maxActive.get() >= 2, "pieces overlapped: " + maxActive.get());
        assertTrue(maxActive.get() <= 3, "never more than maxParallel in flight: " + maxActive.get());
    }

    @Test
    void parallelismStaysBoundedAcrossManyPages() {
        sleepMs = 30;
        CloudPipeline p = pipeline("", "SVKEY", 2);
        List<CloudPipeline.PageIn> pages = new ArrayList<>();
        for (int i = 1; i <= 10; i++) pages.add(new CloudPipeline.PageIn(i, "Page " + i + " text."));
        List<CloudPipeline.PageOut> out = get(p.translatePagesAsync("sarvam", "hi", "en", pages));
        assertEquals(10, out.size());
        for (int i = 0; i < 10; i++) { assertEquals(i + 1, out.get(i).page()); assertTrue(out.get(i).ok()); assertEquals("S:Page " + (i + 1) + " text.", out.get(i).translation()); }
        assertTrue(maxActive.get() <= 2, "gate held: " + maxActive.get());
    }

    @Test
    void aRateLimitIsRetriedAndThenSucceeds() {
        failFirst = 2;
        CloudPipeline p = pipeline("AZKEY", "", 2);
        CloudPipeline.Translation t = get(p.translateAsync("azure", "Hello.", "kn", "en"));
        assertTrue(t.text().startsWith("kn:"));
        assertEquals(3, calls.get(), "two 429 answers, then the real one");
    }

    @Test
    void aRefusedKeyIsReportedAtOnceWithoutRetries() {
        CloudPipeline p = pipeline("", "SVKEY", 2);
        CloudException e = assertThrows(CloudException.class, () -> get(p.translateAsync("sarvam", "UNAUTH please", "ta", "en")));
        assertEquals(CloudException.KEY_INVALID, e.getCode());
        assertEquals(1, calls.get());
    }

    @Test
    void aMissingKeyOrUnsupportedLanguageFailsBeforeAnyRequest() {
        CloudPipeline p = pipeline("", "", 2);
        assertEquals(CloudException.KEY_MISSING, assertThrows(CloudException.class, () -> get(p.translateAsync("azure", "Hi", "kn", "en"))).getCode());
        CloudPipeline q = pipeline("AZ", "SV", 2);
        assertEquals(CloudException.UNSUPPORTED, assertThrows(CloudException.class, () -> get(q.translateAsync("sarvam", "Hi", "es", "en"))).getCode());
        assertEquals(CloudException.UNSUPPORTED, assertThrows(CloudException.class, () -> get(q.translateAsync("nope", "Hi", "kn", "en"))).getCode());
        assertEquals(0, calls.get());
    }

    @Test
    void sameLanguageNeedsNoRequest() {
        CloudPipeline p = pipeline("AZ", "SV", 2);
        CloudPipeline.Translation t = get(p.translateAsync("azure", "Hello", "en", "en"));
        assertTrue(t.sameLanguage());
        assertEquals("Hello", t.text());
        assertEquals(0, calls.get());
    }

    @Test
    void oneFailingPageDoesNotSpoilTheOthers() {
        CloudPipeline p = pipeline("", "SVKEY", 3);
        List<CloudPipeline.PageIn> pages = List.of(new CloudPipeline.PageIn(1, "Good one."), new CloudPipeline.PageIn(2, "BAD page"), new CloudPipeline.PageIn(3, "Good three."));
        List<CloudPipeline.PageOut> out = get(p.translatePagesAsync("sarvam", "te", "en", pages));
        assertTrue(out.get(0).ok());
        assertFalse(out.get(1).ok());
        assertEquals(CloudException.BAD_REQUEST, out.get(1).code());
        assertTrue(out.get(2).ok());
    }

    @Test
    void sarvamBulbulReturnsAudioAndRefusesLanguagesItHasNoVoiceFor() {
        CloudPipeline p = pipeline("", "SVKEY", 2);
        SarvamClient.Audio a = get(p.ttsAsync("Namaskara", "kn", "shubh", 0.9));
        assertEquals("audio/wav", a.mime());
        assertEquals("RIFFwav", new String(Base64.getDecoder().decode(a.base64()), StandardCharsets.UTF_8));
        JsonNode b = bodies.get(0);
        assertEquals("bulbul:v3", b.path("model").asText());
        assertEquals("kn-IN", b.path("language_code").asText());
        assertTrue(b.path("target_language_code").isMissingNode(), "text-to-speech uses language_code");
        SarvamClient.Audio v2 = get(p.ttsAsync("Namaskara", "kn", "abhilash", 1.0));
        assertEquals("priya", v2.speaker(), "a bulbul:v2 speaker is never sent to v3 - the default speaker is used");
        assertEquals("shubh", b.path("speaker").asText());
        assertEquals(0.9, b.path("pace").asDouble(), 0.001);
        assertEquals(CloudException.UNSUPPORTED, assertThrows(CloudException.class, () -> get(p.ttsAsync("x", "ur", null, 1))).getCode());
        assertEquals(CloudException.KEY_MISSING, assertThrows(CloudException.class, () -> get(pipeline("", "", 1).ttsAsync("x", "kn", null, 1))).getCode());
    }

    @Test
    void theWholeDocumentJobRunsThroughTheJobServiceAndReportsPagesIncrementally() throws Exception {
        CloudPipeline p = pipeline("", "SVKEY", 2);
        List<JobMessage> sent = new ArrayList<>();
        JobQueue queue = new JobQueue() {
            public String name() { return "test"; }
            public void publish(JobMessage m) { sent.add(m); }
        };
        Path tmp = Files.createTempDirectory("jobs-test");
        JobService jobs = new JobService(new JobStore(50), null, queue, (n, d) -> "unused", t -> new JobError("X", String.valueOf(t.getMessage()), null),
                tmp, Clock.systemUTC(), Duration.ofMinutes(5));
        jobs.registerProgressWorker(JobService.TYPE_TRANSLATE_DOC, new CloudDocJobWorker(p));
        List<CloudDocJobWorker.Page> pages = new ArrayList<>();
        for (int i = 1; i <= 5; i++) pages.add(new CloudDocJobWorker.Page(i, "Page " + i + "."));
        byte[] payload = om.writeValueAsBytes(new CloudDocJobWorker.Payload("sarvam", "ml", "en", pages));

        JobRecord rec = jobs.submit(JobService.TYPE_TRANSLATE_DOC, "doc.json", payload);
        assertEquals(1, sent.size());
        assertEquals(JobStatus.QUEUED, rec.getStatus());
        jobs.process(sent.get(0));

        assertEquals(JobStatus.DONE, rec.getStatus());
        JobProgress jp = (JobProgress) rec.getResult();
        assertEquals(5, jp.done());
        Map<String, Object> first = jp.slice(0);
        assertEquals(5, first.get("total"));
        assertEquals(0, first.get("failed"));
        assertEquals(5, ((List<?>) first.get("items")).size());
        Map<String, Object> rest = jp.slice(3);
        assertEquals(2, ((List<?>) rest.get("items")).size(), "polling with since=3 only returns what the page has not seen");
        assertEquals(5, rest.get("next"));
        assertEquals("S:Page 1.", ((Map<?, ?>) ((List<?>) first.get("items")).get(0)).get("translation"));
        assertFalse(Files.exists(Path.of(sent.get(0).path())), "the temp file is removed");
    }

    @Test
    void aJobWithAMissingKeyFailsWithTheCloudCodeNotAGenericError() throws Exception {
        CloudPipeline p = pipeline("", "", 2);
        List<JobMessage> sent = new ArrayList<>();
        JobQueue queue = new JobQueue() {
            public String name() { return "test"; }
            public void publish(JobMessage m) { sent.add(m); }
        };
        JobService jobs = new JobService(new JobStore(50), null, queue, (n, d) -> "unused",
                t -> t instanceof CloudException ce ? new JobError(ce.getCode(), ce.getMessage(), ce.getGuidance()) : new JobError("INTERNAL_ERROR", "x", null),
                Files.createTempDirectory("jobs-test2"), Clock.systemUTC(), Duration.ofMinutes(5));
        jobs.registerProgressWorker(JobService.TYPE_TRANSLATE_DOC, new CloudDocJobWorker(p));
        byte[] payload = om.writeValueAsBytes(new CloudDocJobWorker.Payload("sarvam", "ml", "en", List.of(new CloudDocJobWorker.Page(1, "Hi."))));
        JobRecord rec = jobs.submit(JobService.TYPE_TRANSLATE_DOC, "doc.json", payload);
        jobs.process(sent.get(0));
        // the worker reports a per-page failure through the progress (the job itself is DONE; the page sees failed=1 and the code)
        JobProgress jp = (JobProgress) rec.getResult();
        assertEquals(1, jp.slice(0).get("failed"));
        Map<?, ?> item = (Map<?, ?>) ((List<?>) jp.slice(0).get("items")).get(0);
        assertEquals(CloudException.KEY_MISSING, item.get("code"));
    }
}
