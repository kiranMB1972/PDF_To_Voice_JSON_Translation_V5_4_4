package com.org.lang;

import com.org.lang.ai.ProofreadGuard;
import com.org.lang.dict.DictionaryRegistry;
import com.org.lang.dict.HunspellDictionary;
import com.org.lang.ocr.TesseractOcr;
import com.org.lang.spell.SpellService;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Random;

import static org.junit.jupiter.api.Assertions.*;
import static org.junit.jupiter.api.Assumptions.assumeTrue;

/** The dictionary engine, the spell service, OCR and the AI guard - all against the REAL bundled dictionaries and the real Tesseract (when installed). */
class LanguageCoreTest {

    static DictionaryRegistry registry;
    static SpellService spell;

    @BeforeAll
    static void load() {
        registry = new DictionaryRegistry();
        spell = new SpellService(registry);
    }

    private static List<String> sample(String lang, int n, long seed) {
        List<String> roots = new ArrayList<>(registry.get(lang).roots());
        roots.removeIf(w -> w.codePointCount(0, w.length()) < 4 || w.contains(" ") || w.codePoints().anyMatch(c -> !Character.isLetter(c) && Character.getType(c) != Character.NON_SPACING_MARK && Character.getType(c) != Character.COMBINING_SPACING_MARK));
        java.util.Collections.sort(roots);
        java.util.Collections.shuffle(roots, new Random(seed));
        return roots.subList(0, Math.min(n, roots.size()));
    }

    @Test
    void allTenLanguagesLoadAndEveryRootOfASampleIsAccepted() {
        assertEquals(10, DictionaryRegistry.LANGUAGES.size());
        for (String lang : DictionaryRegistry.LANGUAGES.keySet()) {
            HunspellDictionary d = registry.get(lang);
            assertTrue(d.wordCount() > 10000, lang + " words: " + d.wordCount());
            for (String w : sample(lang, 150, 3)) assertTrue(d.spell(w), lang + ": " + w);
        }
        assertTrue(registry.info().stream().allMatch(m -> Boolean.TRUE.equals(m.get("loaded"))));
        assertThrows(IllegalArgumentException.class, () -> registry.get("xx"));
    }

    @Test
    void damagedWordsAreRejectedAndTheOriginalIsSuggested_forEverySouthIndianLanguage() {
        for (String lang : List.of("kn", "ta", "te", "ml", "hi", "mr", "ur")) {
            HunspellDictionary d = registry.get(lang);
            int rejected = 0, offered = 0, total = 0;
            for (String w : sample(lang, 60, 9)) {
                int cut = w.length() / 2;
                String broken = w.substring(0, cut) + w.substring(cut + 1);               // one character lost
                if (d.spell(broken)) continue;                                              // the damaged form happens to be another real word
                total++; rejected++;
                if (d.suggest(broken, 6).contains(w)) offered++;
            }
            assertTrue(total >= 30, lang + " usable samples: " + total);
            assertTrue(offered >= 0.7 * total, lang + ": the right word was among the 6 suggestions only " + offered + " of " + total + " times");
        }
    }

    @Test
    void englishSpellingStemsAndCaseFollowRealHunspell() {
        HunspellDictionary en = registry.get("en");
        assertTrue(en.spell("school")); assertTrue(en.spell("Walked")); assertTrue(en.spell("WALKED")); assertTrue(en.spell("cats"));
        assertFalse(en.spell("teh")); assertFalse(en.spell("colour"), "American dictionary");
        assertTrue(en.suggest("teh", 5).contains("the"));
        assertTrue(en.stems("walked").contains("walk")); assertTrue(en.stems("cats").contains("cat")); assertTrue(en.stems("zzzzqq").isEmpty());
        assertTrue(en.spell("123") && en.spell("2026-11-06"), "numbers are never misspelled");
        assertTrue(registry.get("es").spell("ni\u00F1os")); assertTrue(registry.get("fr").spell("\u00E9cole"));
    }

    @Test
    void composedAndDecomposedUnicodeFindTheSameWord() {
        HunspellDictionary kn = registry.get("kn");
        String w = sample("kn", 1, 1).get(0);
        assertTrue(kn.spell(Normalizer.normalize(w, Normalizer.Form.NFD)));
        assertTrue(kn.spell(Normalizer.normalize(w, Normalizer.Form.NFC)));
    }

    @Test
    void spellServiceReportsPositionsHandlesApostrophesAndScoresRealLanguageAgainstJunk() {
        List<String> good = sample("kn", 10, 4);
        String text = String.join(" ", good) + " \u0C95\u0C95\u0C95\u0C95\u0C95\u0C95\u0C95 end";
        SpellService.Result r = spell.check("kn", text, 3);
        assertEquals(1, r.issues().stream().filter(i -> i.word().equals("\u0C95\u0C95\u0C95\u0C95\u0C95\u0C95\u0C95")).count());
        SpellService.Issue bad = r.issues().get(0);
        assertEquals(text.indexOf(bad.word()), bad.offset());
        assertTrue(r.hitRate() > 0.8 && r.hitRate() < 1.0);
        assertEquals(1.0, spell.hitRate("kn", String.join(" ", good)), 0.0001);
        // the junk a legacy-font PDF produces is not language at all
        String junk = "\u0CA0\u0CA4 \u0CB0\u0C9C\u0CB3 \u0C97\u0CB0\u0CA6\u0CB6\u0CB0\u0CA8 \u0C9C\u0CC6 \u0CAA\u0CA1 \u0CB2 \u0CB0\u0CC6\u0CA1 \u0CA0 \u0CC6\u0CAE\u0C82\u0CB0 \u0CB6\u0CC6\u0CB3\u0CB5\u0C82\u0CB0 \u0CAC\u0CBF \u0C8E \u0C8E\u0CB5\u0CBE\u0CCA\u0CB0\u0CCB\u0CB3 \u0CB9\u0CA3\u0C82";
        assertTrue(spell.hitRate("kn", junk) < 0.3, "junk hit rate " + spell.hitRate("kn", junk));
        // French elision: both parts are words
        assertEquals(0, spell.check("fr", "l'\u00E9cole d'automne", 0).misspelled());
        assertTrue(spell.check("en", "", 0).issues().isEmpty());
    }

    @Test
    void ocrLanguageNamesAreValidatedAndMapped() {
        assertEquals("kan", TesseractOcr.toTesseract("kn")); assertEquals("kan+eng", TesseractOcr.toTesseract("kan+en")); assertEquals("eng", TesseractOcr.toTesseract(""));
        assertEquals("hin+mar", TesseractOcr.toTesseract("hin+mar"));
        assertThrows(TesseractOcr.OcrException.class, () -> TesseractOcr.toTesseract("kn; rm -rf /"));
        assertThrows(TesseractOcr.OcrException.class, () -> TesseractOcr.toTesseract("../../etc"));
        assertThrows(TesseractOcr.OcrException.class, () -> new TesseractOcr("tesseract", 20).read(new byte[4], "kn", 3));
    }

    private static double similarity(String a, String b) {
        a = Normalizer.normalize(a, Normalizer.Form.NFC).replaceAll("\\s+", " ").strip();
        b = Normalizer.normalize(b, Normalizer.Form.NFC).replaceAll("\\s+", " ").strip();
        int[] p = new int[b.length() + 1], c = new int[b.length() + 1];
        for (int j = 0; j <= b.length(); j++) p[j] = j;
        for (int i = 1; i <= a.length(); i++) {
            c[0] = i;
            for (int j = 1; j <= b.length(); j++) c[j] = Math.min(Math.min(c[j - 1] + 1, p[j] + 1), p[j - 1] + (a.charAt(i - 1) == b.charAt(j - 1) ? 0 : 1));
            int[] t = p; p = c; c = t;
        }
        return 1.0 - p[b.length()] / (double) Math.max(1, Math.max(a.length(), b.length()));
    }

    @Test
    void pictureTextIsReadByRealTesseractAndChecked_byTheDictionary_forEveryLanguage() throws IOException {
        TesseractOcr ocr = new TesseractOcr("tesseract", 60);
        List<String> installed = ocr.installedLanguages();
        assumeTrue(!installed.isEmpty(), "Tesseract is not installed on this machine - OCR round trip skipped");
        for (String lang : List.of("kn", "ta", "te", "ml", "hi", "mr", "en")) {
            if (!installed.contains(TesseractOcr.toTesseract(lang))) continue;
            byte[] png = getClass().getResourceAsStream("/ocr/ocr_" + lang + ".png").readAllBytes();
            String expected = new String(getClass().getResourceAsStream("/ocr/ocr_" + lang + ".txt").readAllBytes(), StandardCharsets.UTF_8);
            TesseractOcr.Result r = ocr.read(png, lang, 6);
            assertTrue(similarity(expected, r.text()) >= 0.95, lang + ": OCR similarity " + similarity(expected, r.text()) + " got: " + r.text());
            assertTrue(spell.hitRate(lang, r.text()) >= 0.75, lang + ": the dictionary recognises the OCR text: " + spell.hitRate(lang, r.text()));
        }
    }

    @Test
    void aMissingOcrLanguageIsAClearError() throws IOException {
        TesseractOcr ocr = new TesseractOcr("tesseract", 60);
        assumeTrue(!ocr.installedLanguages().isEmpty());
        byte[] png = getClass().getResourceAsStream("/ocr/ocr_en.png").readAllBytes();
        TesseractOcr.OcrException e = assertThrows(TesseractOcr.OcrException.class, () -> ocr.read(png, "zzz", 6));
        assertEquals("OCR_LANGUAGE_MISSING", e.code());
        assertThrows(TesseractOcr.OcrException.class, () -> new TesseractOcr("/no/such/tesseract", 10).read(png, "en", 6));
    }

    @Test
    void theAiAnswerIsAcceptedOnlyWhenItIsStillTheSameTextInTheSameScript() {
        String kn = "\u0C95\u0CA8\u0CCD\u0CA8\u0CA1 \u0CAD\u0CBE\u0CB7\u0CC6 \u0CB8\u0CC1\u0C82\u0CA6\u0CB0 25 \u0CAA\u0CA6\u0C97\u0CB3\u0CC1";
        assertTrue(ProofreadGuard.check(kn, kn.replace("\u0CB8\u0CC1\u0C82\u0CA6\u0CB0", "\u0CB8\u0CC1\u0C82\u0CA6\u0CB0\u0CB5\u0CBE\u0CA6")).accepted());
        assertFalse(ProofreadGuard.check(kn, "").accepted());
        assertFalse(ProofreadGuard.check(kn, "Sure, here is the corrected text: " + kn).accepted());
        assertFalse(ProofreadGuard.check(kn, "Kannada language is beautiful and has 25 words").accepted(), "translated to English");
        assertFalse(ProofreadGuard.check(kn, kn.replace("25", "26")).accepted(), "a number changed");
        assertFalse(ProofreadGuard.check(kn, kn + kn + kn).accepted(), "far too long");
    }
}
