package com.org.pdfplatform.humanvoice;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class HumanVoiceServicesTest {

    private final FemaleVoiceService female = new FemaleVoiceService();
    private final MaleVoiceService male = new MaleVoiceService();

    @Test
    void femaleKeepsNaturalPitchAndPrefersFeminineNames() throws Exception {
        var all = female.profiles().get();
        assertTrue(all.size() >= 15);
        all.values().forEach(p -> assertTrue(p.pitch() <= 1.0 && p.pitch() >= 0.95 && p.gender().equals("female"), p.lang()));
        assertEquals("Elvira", all.get("es").preferred().get(0));
        assertEquals("Denise", all.get("fr").preferred().get(0));
    }

    @Test
    void maleIsLowerAndSlowerThanFemaleInEveryLanguage() throws Exception {
        var f = female.profiles().get();
        male.profiles().get().forEach((k, m) -> {
            assertTrue(m.pitch() < f.get(k).pitch(), k);
            assertTrue(m.rate() <= f.get(k).rate(), k);
            assertTrue(m.gap() >= f.get(k).gap(), k);
            assertEquals("male", m.gender());
        });
        assertEquals("Alvaro", male.profile("es-ES").get().preferred().get(0));
        assertEquals("Henri", male.profile("fr").get().preferred().get(0));
    }

    @Test
    void unknownLanguageGetsTheGeneralProfile() throws Exception {
        assertEquals("all", female.profile("xx-YY").get().lang());
        assertEquals("all", male.profile(null).get().lang());
    }

    @Test
    void maleSentenceEndFallsAndBreathesLongerWhereFemaleStaysLevel() throws Exception {
        List<VoicePiece> f = female.plan("Hola amigos. Como estas?", "es").get();
        List<VoicePiece> m = male.plan("Hola amigos. Como estas?", "es").get();
        assertEquals(2, f.size());
        assertTrue(m.get(0).pitchMul() < f.get(0).pitchMul());
        assertTrue(m.get(0).pauseMs() > f.get(0).pauseMs());
        assertTrue(f.get(1).pitchMul() > f.get(0).pitchMul());
    }

    @Test
    void arabicQuestionMarkAndEmptyText() throws Exception {
        assertEquals(1, female.plan("كيف حالك؟", "ar").get().size());
        assertTrue(male.plan("  ", "fr").get().isEmpty());
    }
}
