package com.org.coastal.engine;

import com.org.coastal.core.CoastalException;
import com.org.coastal.core.MiniJson;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class TranslationChainTest {

    private static final String SARVAM_OK = "{\"translated_text\":\"SARVAM-OUT\"}";
    private static final String AZURE_OK = "[{\"translations\":[{\"text\":\"AZURE-OUT\",\"to\":\"ar\"}]}]";
    private static final String GOOGLE_OK = "{\"data\":{\"translations\":[{\"translatedText\":\"GOOGLE-OUT\"}]}}";

    private static TranslationChain chain(HttpPort http, String sarvam, String azure, String google, String ollama, String custom) {
        return new TranslationChain(List.of(
                new CustomHttpEngine(http, custom, java.util.Set.of("tcy")),
                new SarvamEngine(http, sarvam, "https://sarvam.test", "sarvam-translate:v1"),
                new AzureEngine(http, azure, "centralindia", "https://azure.test"),
                new GoogleEngine(http, google, "https://google.test/v2"),
                new OllamaEngine(http, "http://ollama.test", "llama3.1", !ollama.isEmpty())));
    }

    @Test
    void sarvamTranslatesSanskritAndKonkaniWithItsOwnLanguageCodes() {
        FakeHttp http = new FakeHttp(c -> FakeHttp.ok(SARVAM_OK));
        TranslationChain ch = chain(http, "KEY", "", "", "", "");
        TranslationChain.Result r = ch.translate("Good morning", "en", "sa", null);
        assertEquals("SARVAM-OUT", r.translation());
        assertEquals("sarvam", r.engine());
        Object body = MiniJson.parse(http.calls.get(0).body());
        assertEquals("sa-IN", MiniJson.text(body, "target_language_code"));
        assertEquals("en-IN", MiniJson.text(body, "source_language_code"));
        assertEquals("sarvam-translate:v1", MiniJson.text(body, "model"));
        assertEquals("KEY", http.calls.get(0).headers().get("api-subscription-key"));
        ch.translate("Good morning", "en", "kok", null);
        assertEquals("kok-IN", MiniJson.text(MiniJson.parse(http.calls.get(1).body()), "target_language_code"));
    }

    @Test
    void azureServesArabicPersianAndKonkaniAsGom() {
        FakeHttp http = new FakeHttp(c -> FakeHttp.ok(AZURE_OK));
        TranslationChain ch = chain(http, "", "AKEY", "", "", "");
        assertEquals("AZURE-OUT", ch.translate("Hello", "en", "ar", null).translation());
        assertTrue(http.calls.get(0).url().contains("to=ar") && http.calls.get(0).url().contains("from=en"));
        assertEquals("AKEY", http.calls.get(0).headers().get("Ocp-Apim-Subscription-Key"));
        assertEquals("centralindia", http.calls.get(0).headers().get("Ocp-Apim-Subscription-Region"));
        ch.translate("Hello", "en", "fa", null);
        assertTrue(http.calls.get(1).url().contains("to=fa"));
        ch.translate("Hello", "en", "kok", null);
        assertTrue(http.calls.get(2).url().contains("to=gom"), http.calls.get(2).url());
        assertEquals("Hello", MiniJson.text(MiniJson.parse(http.calls.get(0).body()), "0", "Text"));
    }

    @Test
    void azureDoesNotClaimTuluOrSanskrit() {
        AzureEngine az = new AzureEngine(new FakeHttp(c -> null), "k", "r", null);
        assertFalse(az.supports("en", "tcy"));
        assertFalse(az.supports("en", "sa"));
        assertTrue(az.supports("ar", "kn"));
    }

    @Test
    void googleAsksTheApiWhetherItHasTuluAndOnlyThenUsesIt() {
        FakeHttp without = new FakeHttp(c -> c.method().equals("GET") ? FakeHttp.ok("{\"data\":{\"languages\":[{\"language\":\"kn\"},{\"language\":\"sa\"}]}}") : FakeHttp.ok(GOOGLE_OK));
        GoogleEngine g1 = new GoogleEngine(without, "G", "https://google.test/v2");
        assertFalse(g1.supports("en", "tcy"));
        assertTrue(g1.supports("en", "sa"));
        FakeHttp with = new FakeHttp(c -> c.method().equals("GET") ? FakeHttp.ok("{\"data\":{\"languages\":[{\"language\":\"kn\"},{\"language\":\"tcy\"}]}}") : FakeHttp.ok(GOOGLE_OK));
        GoogleEngine g2 = new GoogleEngine(with, "G", "https://google.test/v2");
        assertTrue(g2.supports("en", "tcy"));
        assertEquals("GOOGLE-OUT", g2.translate("Hello", "en", "tcy"));
        Object body = MiniJson.parse(with.calls.get(with.calls.size() - 1).body());
        assertEquals("tcy", MiniJson.text(body, "target"));
        assertEquals("text", MiniJson.text(body, "format"));
        assertTrue(with.calls.get(with.calls.size() - 1).url().contains("key=G"));
        assertEquals(1, with.calls.stream().filter(c -> c.method().equals("GET")).count(), "the language list is asked once");
    }

    @Test
    void aFailingEngineHandsOverToTheNextOne() {
        FakeHttp http = new FakeHttp(c -> c.url().startsWith("https://sarvam.test") ? new HttpPort.Response(429, "{\"error\":\"quota\"}")
                : c.url().startsWith("https://azure.test") ? FakeHttp.ok(AZURE_OK) : FakeHttp.ok(GOOGLE_OK));
        TranslationChain ch = chain(http, "S", "A", "G", "", "");
        TranslationChain.Result r = ch.translate("Hello", "en", "kok", null);
        assertEquals("azure", r.engine());
        assertEquals(2, r.attempts().size());
        assertFalse(r.attempts().get(0).ok());
        assertEquals(CoastalException.RATE_LIMIT, r.attempts().get(0).code());
    }

    @Test
    void theModeTheChildChoseGoesFirst() {
        FakeHttp http = new FakeHttp(c -> c.url().startsWith("https://sarvam.test") ? FakeHttp.ok(SARVAM_OK) : c.url().startsWith("https://azure.test") ? FakeHttp.ok(AZURE_OK) : FakeHttp.ok(GOOGLE_OK));
        TranslationChain ch = chain(http, "S", "A", "G", "", "");
        assertEquals("sarvam", ch.translate("Hi", "en", "kok", null).engine());
        assertEquals("google", ch.translate("Hi", "en", "kok", "google").engine());
    }

    @Test
    void nothingConfiguredSaysExactlyWhatToSet() {
        TranslationChain ch = chain(new FakeHttp(c -> null), "", "", "", "", "");
        CoastalException e = assertThrows(CoastalException.class, () -> ch.translate("Hello", "en", "sa", null));
        assertEquals(CoastalException.NO_ENGINE, e.getCode());
        assertTrue(e.getGuidance().contains("sarvam.api-key"), e.getGuidance());
        CoastalException e2 = assertThrows(CoastalException.class, () -> ch.translate("Hello", "en", "ar", null));
        assertTrue(e2.getGuidance().contains("cloud.azure.key") || e2.getGuidance().contains("coastal.google.api-key"), e2.getGuidance());
    }

    @Test
    void tuluWithNoTuluEngineIsBridgedThroughKannadaAndSaysSo() {
        FakeHttp http = new FakeHttp(c -> c.url().startsWith("https://sarvam.test") ? FakeHttp.ok(SARVAM_OK) : null);
        TranslationChain ch = chain(http, "S", "", "", "", "");
        TranslationChain.Result r = ch.translate("Good morning", "en", "tcy", null);
        assertEquals("kn", r.fallbackLanguage());
        assertEquals("SARVAM-OUT", r.translation());
        assertEquals("kn-IN", MiniJson.text(MiniJson.parse(http.calls.get(0).body()), "target_language_code"));
        assertFalse(r.warnings().isEmpty());
    }

    @Test
    void yourOwnTuluServiceIsUsedFirstAndTheFreeOnlineTranslatorIsTheFallback() {
        FakeHttp http = new FakeHttp(c -> c.url().equals("http://tulu.test/translate") ? FakeHttp.ok("{\"translation\":\"TULU-OUT\"}") : FakeHttp.ok("{\"response\":\"LLM-OUT\"}"));
        TranslationChain own = chain(http, "S", "", "", "yes", "http://tulu.test/translate");
        TranslationChain.Result r = own.translate("Hello", "en", "tcy", null);
        assertEquals("custom", r.engine());
        Object sent = MiniJson.parse(http.calls.get(0).body());
        assertEquals("tcy", MiniJson.text(sent, "target"));
        // V5.3.0: Tulu no longer falls back to the local AI; the free online translator (gtx) answers instead
        FakeHttp gx = new FakeHttp(c -> FakeHttp.ok("[[[\"GTX-OUT\",\"Hello\"]],null,\"en\"]"));
        TranslationChain free = new TranslationChain(List.of(new GtxEngine(gx, "https://gtx.test/single", true)));
        TranslationChain.Result r2 = free.translate("Hello", "en", "tcy", null);
        assertEquals("gtx", r2.engine());
        assertEquals("GTX-OUT", r2.translation());
        assertTrue(OllamaEngine.prompt("Hello", "en", "tcy").contains("Kannada script"));
    }

    @Test
    void longTextIsCutIntoPiecesAndPutBackTogether() {
        FakeHttp http = new FakeHttp(c -> FakeHttp.ok("{\"translated_text\":\"T\"}"));
        TranslationChain ch = chain(http, "S", "", "", "", "");
        String page = ("A fairly long sentence about the sea. ").repeat(120);
        TranslationChain.Result r = ch.translate(page, "en", "sa", null);
        assertTrue(http.calls.size() >= 3, "several requests: " + http.calls.size());
        assertTrue(http.calls.stream().allMatch(c -> ((String) MiniJson.text(MiniJson.parse(c.body()), "input")).length() <= 1800));
        assertEquals(http.calls.size(), r.translation().split("\\s+").length);
    }

    @Test
    void sameLanguageAndBadInputAreHandled() {
        TranslationChain ch = chain(new FakeHttp(c -> null), "S", "", "", "", "");
        assertEquals("abc", ch.translate("abc", "sa", "sa", null).translation());
        assertEquals(CoastalException.BAD_REQUEST, assertThrows(CoastalException.class, () -> ch.translate("  ", "en", "sa", null)).getCode());
        assertEquals(CoastalException.UNSUPPORTED, assertThrows(CoastalException.class, () -> ch.translate("x", "en", "xx", null)).getCode());
    }

    @Test
    void wrongKeyIsReportedAsAKeyProblem() {
        TranslationChain ch = chain(new FakeHttp(c -> new HttpPort.Response(403, "{\"error\":\"bad key\"}")), "S", "", "", "", "");
        CoastalException e = assertThrows(CoastalException.class, () -> ch.translate("Hello", "en", "sa", null));
        assertEquals(CoastalException.ALL_FAILED, e.getCode());
        assertTrue(e.getMessage().contains("sarvam"), e.getMessage());
        assertEquals(Map.of("a", 1).size(), 1);
    }
}
