package com.org.coastal.engine;

import com.org.coastal.core.CoastalCatalog;
import com.org.coastal.core.CoastalException;
import com.org.coastal.core.MiniJson;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** V4.4.4: any pair of the languages, through English when needed, many pages in parallel, local AI through an LlmPort (Spring AI in production). */
class HubTest {

    private static TranslationChain chain(HttpPort http, String sarvam, String azure, LlmPort llm) {
        return new TranslationChain(List.of(new SarvamEngine(http, sarvam, "https://sarvam.test", null), new AzureEngine(http, azure, "r", "https://azure.test"),
                new OllamaEngine(llm, "llama3.1", llm != null)));
    }

    private static final LlmPort FAKE_LLM = new LlmPort() {
        @Override public String complete(String prompt) { return "LLM:" + prompt.length(); }
        @Override public String describe() { return "fake"; }
    };

    @Test
    void spanishToMalayalamGoesThroughEnglishWhenNoEngineDoesItDirectly() {
        // Sarvam knows ml<->en but not es; Azure has no key. Spanish->English only the local AI can do; English->Malayalam Sarvam.
        FakeHttp http = new FakeHttp(c -> FakeHttp.ok("{\"translated_text\":\"SARVAM\"}"));
        TranslationChain.Result r = chain(http, "K", "", FAKE_LLM).translate("Buenos dias ninos", "es", "ml", null);
        assertTrue(r.pivot(), "through English");
        assertTrue(r.engine().contains("ollama") && r.engine().contains("sarvam"), r.engine());
        assertEquals("SARVAM", r.translation());
        assertFalse(r.warnings().isEmpty());
    }

    @Test
    void indianPairsGoDirectlyThroughSarvamAndAnythingElseThroughTheLocalAiLast() {
        FakeHttp http = new FakeHttp(c -> FakeHttp.ok("{\"translated_text\":\"SARVAM\"}"));
        TranslationChain ch = chain(http, "K", "A", FAKE_LLM);
        assertEquals("sarvam", ch.translate("namaskara", "kn", "ta", null).engine());
        assertEquals("azure", chain(new FakeHttp(c -> FakeHttp.ok("[{\"translations\":[{\"text\":\"AZ\"}]}]")), "", "A", FAKE_LLM).translate("hola", "es", "fr", null).engine());
        assertEquals("ollama", chain(new FakeHttp(c -> null), "", "", FAKE_LLM).translate("hola", "es", "fr", null).engine(), "no key anywhere: the local AI");
    }

    @Test
    void everyOrderedPairOfFifteenLanguagesHasAPlanWhenAllEnginesAreThere() {
        FakeHttp http = new FakeHttp(c -> null);
        TranslationChain ch = chain(http, "K", "A", FAKE_LLM);
        List<String> codes = new java.util.ArrayList<>(CoastalCatalog.EXISTING);
        CoastalCatalog.ALL.forEach(l -> codes.add(l.code()));
        int n = 0;
        for (String f : codes) for (String t : codes) {
            if (f.equals(t)) continue;
            n++;
            if ("tcy".equals(f) || "tcy".equals(t)) continue;      // V5.3.0: Tulu is served by custom / Google / free web translators only (see tuluWithoutAWebTranslatorFallsBackToKannada)
            assertTrue(ch.plan(f, t).ready(), f + " -> " + t);
        }
        assertEquals(15 * 14, n);
    }

    @Test
    void tuluWithoutAWebTranslatorFallsBackToKannada() {
        FakeHttp http = new FakeHttp(c -> FakeHttp.ok("{\"translated_text\":\"SARVAM\"}"));
        TranslationChain ch = chain(http, "K", "A", FAKE_LLM);
        assertFalse(ch.plan("en", "tcy").ready(), "no Tulu engine is configured here: the local AI is no longer used for Tulu (V5.3.0)");
        TranslationChain.Result r = ch.translate("Good morning", "en", "tcy", null);
        assertEquals("kn", r.fallbackLanguage());
        assertFalse(r.warnings().isEmpty());
    }

    @Test
    void withoutAnyKeyOrAiThePlanSaysWhichKeyWouldHelp() {
        TranslationChain ch = chain(new FakeHttp(c -> null), "", "", null);
        TranslationChain.Plan p = ch.plan("kn", "ta");
        assertFalse(p.ready());
        assertTrue(p.needsKey().contains("sarvam") && p.needsKey().contains("azure"), p.needsKey().toString());
    }

    @Test
    void pagesAreTranslatedInParallelInOrderAndOneFailureDoesNotStopTheRest() throws Exception {
        AtomicInteger now = new AtomicInteger(), peak = new AtomicInteger();
        FakeHttp http = new FakeHttp(c -> {
            int v = now.incrementAndGet();
            peak.accumulateAndGet(v, Math::max);
            try { Thread.sleep(40); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
            now.decrementAndGet();
            String in = MiniJson.text(MiniJson.parse(c.body()), "input");
            return in.contains("BAD") ? new HttpPort.Response(400, "{}") : FakeHttp.ok("{\"translated_text\":\"T-" + in + "\"}");
        });
        ExecutorService ex = Executors.newFixedThreadPool(8);
        try {
            BatchTranslator b = new BatchTranslator(chain(http, "K", "", null), ex, 3);
            List<BatchTranslator.PageIn> pages = new java.util.ArrayList<>();
            for (int i = 1; i <= 9; i++) pages.add(new BatchTranslator.PageIn(i, i == 5 ? "BAD page" : "page " + i));
            List<BatchTranslator.PageOut> out = b.translatePages(pages, "kn", "ta", null).get();
            assertEquals(9, out.size());
            for (int i = 0; i < 9; i++) assertEquals(i + 1, out.get(i).page(), "order kept");
            assertFalse(out.get(4).ok(), "the bad page failed alone");
            assertEquals("T-page 1", out.get(0).translation());
            assertEquals(8, out.stream().filter(BatchTranslator.PageOut::ok).count());
            assertTrue(peak.get() > 1 && peak.get() <= 3, "parallel but never above the limit: " + peak.get());
        } finally { ex.shutdown(); }
    }

    @Test
    void theLocalAiPromptNamesBothLanguagesAndCanBeAnyPair() {
        String p = OllamaEngine.prompt("Hola", "es", "ta");
        assertTrue(p.contains("Spanish") && p.contains("Tamil") && p.contains("own script"), p);
        assertTrue(new OllamaEngine(FAKE_LLM, "m", true).supports("es", "ta"));
        assertEquals("LLM:" + OllamaEngine.prompt("Hi", "en", "kn").length(), new OllamaEngine(FAKE_LLM, "m", true).translate("Hi", "en", "kn"));
    }

    @Test
    void noLocalAiMeansNoOllamaEngine() {
        assertFalse(new OllamaEngine(FAKE_LLM, "m", false).configured());
        CoastalException e = org.junit.jupiter.api.Assertions.assertThrows(CoastalException.class, () -> chain(new FakeHttp(c -> null), "", "", null).translate("x", "kn", "ta", null));
        assertEquals(CoastalException.NO_ENGINE, e.getCode());
    }
}
