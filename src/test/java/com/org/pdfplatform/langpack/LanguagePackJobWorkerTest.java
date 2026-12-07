package com.org.pdfplatform.langpack;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.org.pdfplatform.jobs.JobProgress;
import com.org.pdfplatform.lang.LangServiceException;
import com.org.pdfplatform.lang.LanguageGateway;
import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;

class LanguagePackJobWorkerTest {

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final byte[] ALL = "{\"langs\":[\"kn\",\"ta\",\"te\",\"ur\",\"ml\",\"hi\",\"mr\",\"en\",\"es\",\"fr\"]}".getBytes(StandardCharsets.UTF_8);

    /** A Language Service that answers from memory: counts how many requests run at once and can fail one language or be offline. */
    static class FakeGateway extends LanguageGateway {
        final List<String> asked = new CopyOnWriteArrayList<>();
        final AtomicInteger active = new AtomicInteger(), peak = new AtomicInteger(), statusCalls = new AtomicInteger();
        volatile boolean offline;
        volatile String failLang;

        FakeGateway() { super("http://127.0.0.1:1/api/v1/lang", 1000); }

        @Override
        public JsonNode status() {
            statusCalls.incrementAndGet();
            if (offline) throw new LangServiceException("LANG_SERVICE_OFFLINE", 503, "The language service is not running", "Start it.", null);
            return read("{\"service\":\"language-service\",\"ocr\":{\"available\":true,\"languages\":[\"kan\",\"tam\",\"eng\"]}}");
        }

        @Override
        public JsonNode post(String path, Object body) {
            int now = active.incrementAndGet();
            peak.accumulateAndGet(now, Math::max);
            try {
                Thread.sleep(40);
                String lang = String.valueOf(((Map<?, ?>) body).get("lang"));
                asked.add(path + ":" + lang);
                if (lang.equals(failLang)) throw new LangServiceException("LANG_TIMEOUT", 504, "No worker answered in time", "Add replicas.", null);
                return read("{\"lang\":\"" + lang + "\",\"tokens\":1,\"checked\":1,\"misspelled\":0}");
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                throw new IllegalStateException(e);
            } finally {
                active.decrementAndGet();
            }
        }

        private static JsonNode read(String s) {
            try { return JSON.readTree(s); } catch (Exception e) { throw new IllegalStateException(e); }
        }
    }

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> items(JobProgress jp) {
        return (List<Map<String, Object>>) jp.slice(0).get("items");
    }

    @Test
    void everyLanguageIsWarmedInParallelAndReportedOneByOne() throws Exception {
        FakeGateway gw = new FakeGateway();
        AtomicReference<Object> seen = new AtomicReference<>();
        JobProgress jp = (JobProgress) new LanguagePackJobWorker(gw, 4).run("language-packs", ALL, seen::set);
        assertSame(jp, seen.get(), "the progress object is published before the work starts");
        assertEquals(10, jp.done());
        assertEquals(0, jp.slice(0).get("failed"));
        assertEquals(10, gw.asked.size());
        assertTrue(gw.asked.stream().allMatch(a -> a.startsWith("/spell:")), "the dictionary of each language is loaded through the normal /spell door");
        assertTrue(gw.peak.get() > 1, "languages are warmed in parallel");
        assertTrue(gw.peak.get() <= 4, "never more than the configured parallelism, was " + gw.peak.get());
        assertEquals(1, gw.statusCalls.get());
        Map<String, Object> kn = items(jp).stream().filter(i -> "kn".equals(i.get("lang"))).findFirst().orElseThrow();
        assertEquals(Boolean.TRUE, kn.get("dictionary"));
        assertEquals(Boolean.TRUE, kn.get("ocr"), "kan is installed in the fake service");
        Map<String, Object> fr = items(jp).stream().filter(i -> "fr".equals(i.get("lang"))).findFirst().orElseThrow();
        assertEquals(Boolean.FALSE, fr.get("ocr"), "fra is not installed");
    }

    @Test
    void oneFailingLanguageDoesNotStopTheOthers() throws Exception {
        FakeGateway gw = new FakeGateway();
        gw.failLang = "ml";
        JobProgress jp = (JobProgress) new LanguagePackJobWorker(gw, 3).run("language-packs", ALL, p -> { });
        assertEquals(10, jp.done());
        assertEquals(1, jp.slice(0).get("failed"));
        Map<String, Object> ml = items(jp).stream().filter(i -> "ml".equals(i.get("lang"))).findFirst().orElseThrow();
        assertEquals(Boolean.FALSE, ml.get("ok"));
        assertEquals("LANG_TIMEOUT", ml.get("code"));
    }

    @Test
    void anOfflineServiceIsReportedOncePerLanguageWithoutKnockingAgain() throws Exception {
        FakeGateway gw = new FakeGateway();
        gw.offline = true;
        JobProgress jp = (JobProgress) new LanguagePackJobWorker(gw, 4).run("language-packs", ALL, p -> { });
        assertEquals(10, jp.done());
        assertEquals(10, jp.slice(0).get("failed"));
        assertEquals(0, gw.asked.size(), "no /spell request is sent to a service that is not there");
        assertEquals("LANG_SERVICE_OFFLINE", items(jp).get(0).get("code"));
    }

    @Test
    void unknownAndRepeatedLanguagesAreIgnored() throws Exception {
        FakeGateway gw = new FakeGateway();
        byte[] in = "{\"langs\":[\"kn\",\"kn\",\"xx\",\"../etc\",\"fr\"]}".getBytes(StandardCharsets.UTF_8);
        JobProgress jp = (JobProgress) new LanguagePackJobWorker(gw, 2).run("language-packs", in, p -> { });
        assertEquals(2, jp.done());
        assertEquals(2, gw.asked.size());
    }
}
