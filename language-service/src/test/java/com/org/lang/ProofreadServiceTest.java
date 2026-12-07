package com.org.lang;

import com.org.lang.ai.ProofreadService;
import com.org.lang.dict.DictionaryRegistry;
import com.org.lang.spell.SpellService;
import org.junit.jupiter.api.Test;

import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;

class ProofreadServiceTest {

    private final SpellService spell = new SpellService(new DictionaryRegistry());

    @Test
    void withoutAnAiModelTheDictionaryAloneCorrectsOnlyWhatIsClear() {
        ProofreadService p = new ProofreadService(spell, Optional.empty());
        assertFalse(p.aiAvailable());
        Map<String, Object> r = p.proofread("en", "The cat sat on teh mat", true);
        assertEquals("dictionary", r.get("source"));
        assertEquals("The cat sat on the mat", r.get("corrected"));
        assertTrue(((Double) r.get("hitRateAfter")) > ((Double) r.get("hitRateBefore")));
        assertTrue(String.valueOf(r.get("note")).contains("No AI model"));
    }

    @Test
    void cleanTextIsLeftAlone() {
        Map<String, Object> r = new ProofreadService(spell, Optional.empty()).proofread("en", "The cat sat on the mat", true);
        assertEquals("none", r.get("source")); assertEquals("The cat sat on the mat", r.get("corrected"));
    }

    @Test
    void aGoodAiAnswerIsUsedWhenTheGuardAndTheDictionaryAgree() {
        ProofreadService p = new ProofreadService(spell, Optional.of((lang, name, text, issues) -> {
            assertFalse(issues.isEmpty(), "the AI is told what the dictionary found"); assertEquals("English", name);
            return Optional.of("The cat sat on the mat today");
        }));
        Map<String, Object> r = p.proofread("en", "The cat sat on teh mat today", true);
        assertEquals("ai", r.get("source")); assertEquals("The cat sat on the mat today", r.get("corrected"));
    }

    @Test
    void anAiAnswerThatTranslatesAddsAnIntroductionOrBreaksNumbersIsRefused() {
        for (String bad : new String[]{"Sure, here is the corrected text: The cat sat on the mat", "El gato se sent\u00F3 en la alfombra", "The cat sat on teh mat 99"}) {
            ProofreadService p = new ProofreadService(spell, Optional.of((l, n, t, i) -> Optional.of(bad)));
            Map<String, Object> r = p.proofread("en", "The cat sat on teh mat 25", true);
            assertNotEquals("ai", r.get("source"), bad);
            assertTrue(String.valueOf(r.get("note")).length() > 0);
        }
    }

    @Test
    void aFailingOrSilentModelFallsBackToTheDictionary() {
        Map<String, Object> a = new ProofreadService(spell, Optional.of((l, n, t, i) -> { throw new java.io.IOException("connection refused"); })).proofread("en", "a teh b", true);
        assertTrue(String.valueOf(a.get("note")).contains("could not be reached")); assertEquals("a the b", a.get("corrected"));
        Map<String, Object> b = new ProofreadService(spell, Optional.of((l, n, t, i) -> Optional.empty())).proofread("en", "a teh b", true);
        assertTrue(String.valueOf(b.get("note")).contains("no answer"));
    }

    @Test
    void useAiFalseNeverCallsTheModel() {
        ProofreadService p = new ProofreadService(spell, Optional.of((l, n, t, i) -> { fail("must not be called"); return Optional.empty(); }));
        assertEquals("dictionary", p.proofread("en", "a teh b", false).get("source"));
    }
}
