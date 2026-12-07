package com.org.pdfplatform.legacy;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** V5.3.3.1 - Nudi / Baraha to Unicode Kannada; samples are real text layers of the Class 9 Kannada books (KTBS 2026-27). */
class NudiConverterTest {

    @Test
    void karnatakaGovernmentLineIsReadable() {
        assertEquals("ಕರ್ನಾಟಕ ಸರ್ಕಾರ", NudiConverter.convert("PÀ£ÁðlPÀ ¸ÀPÁðgÀ"));                  // reph moved in front
        assertEquals("ಒಂಬತ್ತನೆಯ ತರಗತಿ", NudiConverter.convert("MA§vÀÛ£ÉAiÀÄ vÀgÀUÀw"));
    }

    @Test
    void conjunctsAndTwoPartVowelsAreJoined() {
        assertEquals("ಪಠ್ಯಪುಸ್ತಕ", NudiConverter.convert("¥ÀoÀå¥ÀÅ¸ÀÛPÀ"));
        assertEquals("ಮಾನಸಗಂಗೋತ್ರಿ", NudiConverter.convert("ªÀiÁ£À¸ÀUÀAUÉÆÃwæ"));                   // ee + o, ra-ottu after ti
        assertEquals("ಮೈಸೂರು", NudiConverter.convert("ªÉÄÊ¸ÀÆgÀÄ"));
        assertEquals("ಇದಕ್ಕೆ", NudiConverter.convert("EzÀPÉÌ"));                                    // vowel sign typed before the ottu
        assertEquals("ಸಂಸ್ಕೃತ", NudiConverter.convert("¸ÀA¸ÀÌøvÀ"));
        assertEquals("ಪ್ರೌಢ", NudiConverter.convert("¥ËæqsÀ"));
    }

    @Test
    void maYaAndAspiratesAreRecognised() {
        assertEquals("ಮುಖ್ಯಸ್ಥ", NudiConverter.convert("ªÀÄÄRå¸ÀÜ"));
        assertEquals("ಭಾಷಾವಿಜ್ಞಾನ", NudiConverter.convert("¨sÁµÁ«eÁÕ£À"));
        assertEquals("ಜಯನಗರ", NudiConverter.convert("dAiÀÄ£ÀUÀgÀ"));
        assertEquals("ಸಂಧಿ", NudiConverter.convert("¸ÀA¢ü"));
    }

    @Test
    void digitsPunctuationAndSpacesStay() {
        assertEquals("ಬೆಂಗಳೂರು-560 003.", NudiConverter.convert("¨ÉAUÀ¼ÀÆgÀÄ-560 003."));
    }

    @Test
    void lettersSpreadByAJustifiedLineAreJoined() {
        assertEquals("ಕೊಂಡು", NudiConverter.convert("PÉ ÆAqÀÄ"));
        assertEquals("ಮುಳು", NudiConverter.convert("ª ÀÄÄ¼ÀÄ"));
    }

    @Test
    void englishPagesAreNeverNudi() {
        assertFalse(NudiConverter.convertible("The quick brown fox jumps over the lazy dog. Reading every day makes me smart and kind to all people."));
        assertFalse(NudiConverter.convertible("Él está en la canción. Ça va très bien, merci à vous, élève été."));
        assertTrue(NudiConverter.convertible("¥ÁoÀ ªÀiÁqÀÄªÀ ªÀÄÄ£Àß ºÀ¢ºÀÀgÉAiÀÄzÀ ºÀÄqÀÄUÀjUÉ PÀ£ÀßqÀ PÀ°¸ÀÄªÀÅzÀÄ JAzÀgÉÃ£ÀÄ?"));
    }

    @Test
    void guessingKeepsTheEnglishWatermark() {
        List<String> out = NudiConverter.repairPages(List.of("@KTBS NOT TO BE REPUBLISHED ¥ÁoÀ ªÀiÁqÀÄªÀ ªÀÄÄ£Àß ºÀ¢ºÀÀgÉAiÀÄzÀ PÀ£ÀßqÀ PÀ°¸ÀÄªÀÅzÀÄ", "Plain English page"));
        assertTrue(out.get(0).startsWith("@KTBS NOT TO BE REPUBLISHED ಪಾಠ ಮಾಡುವ"), out.get(0));
        assertEquals("Plain English page", out.get(1));
    }

    @Test
    void fontNamesOfAllScriptsAreKnown() {
        assertTrue(LegacyFontRegistry.find("IDEFPX+Nudi01k").convertible());
        assertEquals("kan", LegacyFontRegistry.find("TERONB+Nudi01eBold").ocrLang());
        assertEquals("kan", LegacyFontRegistry.find("BRH Kannada").ocrLang());
        assertEquals("tam", LegacyFontRegistry.find("Bamini").ocrLang());
        assertEquals("tam", LegacyFontRegistry.find("ABCDEF+TAM-Kambar").ocrLang());
        assertEquals("tel", LegacyFontRegistry.find("Eenadu").ocrLang());
        assertEquals("mal", LegacyFontRegistry.find("ML-TTKarthika").ocrLang());
        assertEquals("hin+mar", LegacyFontRegistry.find("Kruti Dev 010").ocrLang());
        assertEquals("ori", LegacyFontRegistry.find("Akruti OriPriya").ocrLang());
        assertNotNull(LegacyFontRegistry.find("Shree-Dev-0714"));
        assertFalse(LegacyFontRegistry.find("Shree-Dev-0714").junkWhenNotConverted());      // its own page converter (V5.3.1) decides
    }

    @Test
    void unicodeAndLatinFontsAreNeverLegacy() {
        for (String f : new String[]{"TimesNewRomanPS-BoldMT", "ArialMT", "Tunga", "NotoSansKannada-Regular", "Nirmala UI", "Latha", "Mangal", "Gautami",
                "Kartika", "Calibri", "Amaranth", "Pothana2000", "SymbolMT"}) {
            assertNull(LegacyFontRegistry.find("ABCDEF+" + f), f);
        }
    }

    @Test
    void unicodeNudiFontsAreNeverConverted() {                                   // V5.3.3.2: KTBS Class 10 Science (NudiUni01e)
        assertNull(LegacyFontRegistry.find("EOIOTF+NudiUni01e"));
        assertNull(LegacyFontRegistry.find("Nudi Unicode 01e"));
        assertNotNull(LegacyFontRegistry.find("CLJCRJ+Nudi01eBold"));
    }

    @Test
    void doubledVowelSignsOfUnicodeFontsAreRepaired() {
        assertEquals("ಮುನ್ನುಡಿ ತಮ್ಮ ಅರ್ಥ ಕಾರ್ಯಕ್ರಮ ಆಲೋಚನೆ ಪೂರ್ವಜ್ಞಾನ",
                IndicTextRepair.repair("ಮುುನ್ನುು\uFFFDಡಿ ತಮ್ಮಮ ಅರ್ಥಥ ಕಾಾರ್ಯಯಕ್ರರಮ ಆಲೋ\uFFFD\uFFFDೋಚನೆೆ ಪೂ\uFFFDರ್ವವಜ್ಞಾಾನ"));
        String fine = "ಅಮ್ಮಮ್ಮ ಬಂದರು";
        assertTrue(IndicTextRepair.repair(fine) == fine, "ordinary text is untouched");
        assertEquals("नमस्ते दुनिया", IndicTextRepair.repair("नमस्तेे दुुनियाा"), "the same for every Indian script");
    }
}
