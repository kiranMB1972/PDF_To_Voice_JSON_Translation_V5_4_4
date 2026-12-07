package com.org.lang.ai;

import com.org.lang.dict.DictionaryRegistry;
import com.org.lang.spell.SpellService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Proofreading = the DICTIONARY finds the doubtful words (with suggestions), the AI model (Spring AI) may rewrite the text using exactly those findings,
 * and the result is accepted only when {@link ProofreadGuard} says it is still the same text AND the dictionary agrees it got better.
 * Without an AI model (or when it fails) the answer is the dictionary's findings alone - nothing is ever invented.
 */
@Service
public class ProofreadService {

    /** Anything that can rewrite text with the help of the dictionary's findings (the Spring AI client in production, a fake in tests). */
    @FunctionalInterface
    public interface Corrector {
        Optional<String> correct(String lang, String languageName, String text, List<SpellService.Issue> issues) throws Exception;
    }

    private final SpellService spell;
    private final Corrector corrector;

    @Autowired
    public ProofreadService(SpellService spell, Optional<Corrector> corrector) {
        this.spell = spell;
        this.corrector = corrector.orElse(null);
    }

    /** True when b is a and only two neighbouring letters changed places ("teh" / "the"): a near-certain typo, safe to fix without asking. */
    static boolean swappedNeighbours(String a, String b) {
        if (a.length() != b.length()) return false;
        int i = 0;
        while (i < a.length() && a.charAt(i) == b.charAt(i)) i++;
        return i + 1 < a.length() && a.charAt(i) == b.charAt(i + 1) && a.charAt(i + 1) == b.charAt(i) && a.substring(i + 2).equals(b.substring(i + 2));
    }

    public boolean aiAvailable() { return corrector != null; }

    public Map<String, Object> proofread(String lang, String text, boolean useAi) {
        SpellService.Result before = spell.check(lang, text, 3);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("lang", lang);
        out.put("original", text);
        out.put("issues", before.issues());
        out.put("hitRateBefore", before.hitRate());
        String corrected = text, source = "none", note = "";
        if (before.misspelled() == 0) {
            note = "The dictionary found nothing to correct.";
        } else if (useAi && corrector != null) {
            try {
                Optional<String> ai = corrector.correct(lang, DictionaryRegistry.LANGUAGES.get(lang), text, before.issues());
                if (ai.isEmpty()) {
                    note = "The AI model gave no answer; the dictionary's suggestions are shown.";
                } else {
                    ProofreadGuard.Verdict v = ProofreadGuard.check(text, ai.get());
                    double after = v.accepted() ? spell.hitRate(lang, ai.get()) : 0;
                    if (v.accepted() && after >= before.hitRate()) { corrected = ai.get().strip(); source = "ai"; }
                    else note = v.accepted() ? "The AI text was not better by the dictionary's measure, so the original is kept." : "The AI answer was refused: " + v.reason();
                }
            } catch (Exception e) {
                note = "The AI model could not be reached (" + e.getClass().getSimpleName() + "); the dictionary's suggestions are shown.";
            }
        } else if (useAi) {
            note = "No AI model is configured; the dictionary's suggestions are shown.";
        }
        if (source.equals("none") && before.misspelled() > 0) {                                  // dictionary-only correction: replace a word only when there is ONE suggestion or the top one is a swapped pair of letters
            StringBuilder sb = new StringBuilder(); int pos = 0; List<String> applied = new ArrayList<>();
            for (SpellService.Issue i : before.issues()) {
                if (!i.suggestions().isEmpty() && (i.suggestions().size() == 1 || swappedNeighbours(i.word(), i.suggestions().get(0)))) {
                    String fix = i.suggestions().get(0);
                    sb.append(text, pos, i.offset()).append(fix); pos = i.offset() + i.length(); applied.add(i.word() + " -> " + fix);
                }
            }
            if (!applied.isEmpty()) { sb.append(text.substring(pos)); corrected = sb.toString(); source = "dictionary"; out.put("applied", applied); }
        }
        out.put("corrected", corrected);
        out.put("source", source);
        out.put("hitRateAfter", spell.hitRate(lang, corrected));
        out.put("note", note);
        return out;
    }
}
