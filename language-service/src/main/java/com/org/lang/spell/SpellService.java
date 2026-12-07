package com.org.lang.spell;

import com.org.lang.dict.DictionaryRegistry;
import com.org.lang.dict.HunspellDictionary;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Spell check, stems and a dictionary-based quality score for any of the ten languages. */
@Service
public class SpellService {

    public record Issue(String word, int offset, int length, List<String> suggestions) { }

    public record Result(String lang, int tokens, int checked, int misspelled, double hitRate, boolean truncated, List<Issue> issues) { }

    // letters + combining marks + digits + zero-width joiners (they are part of Indic words), joined by a single apostrophe or hyphen
    private static final String W = "[\\p{L}\\p{M}\\p{N}\\u200C\\u200D]+";
    static final Pattern TOKEN = Pattern.compile(W + "(?:['\\u2019\\-]" + W + ")*");
    static final int MAX_TOKENS = 20000, MAX_SUGGEST_ISSUES = 60;

    private final DictionaryRegistry dictionaries;

    public SpellService(DictionaryRegistry dictionaries) { this.dictionaries = dictionaries; }

    /** A token is fine when it, or (for an apostrophe / hyphen compound such as French "l'ecole") each of its parts, is in the dictionary. */
    static boolean ok(HunspellDictionary d, String token) {
        if (d.spell(token)) return true;
        if (token.indexOf('\'') >= 0 || token.indexOf('\u2019') >= 0 || token.indexOf('-') >= 0) {
            String[] parts = token.split("['\\u2019\\-]");
            boolean all = parts.length > 1;
            for (String p : parts) { if (p.codePointCount(0, p.length()) > 1 && !d.spell(p)) { all = false; break; } }
            return all;
        }
        return false;
    }

    public Result check(String lang, String text, int maxSuggestions) {
        HunspellDictionary d = dictionaries.get(lang);
        List<Issue> issues = new ArrayList<>();
        int tokens = 0, checked = 0, bad = 0;
        boolean truncated = false;
        Matcher m = TOKEN.matcher(text == null ? "" : text);
        while (m.find()) {
            if (++tokens > MAX_TOKENS) { truncated = true; tokens--; break; }
            String t = m.group();
            if (t.codePointCount(0, t.length()) < 2 || t.codePoints().anyMatch(Character::isDigit)) continue;      // single letters and numbers are not judged
            checked++;
            if (!ok(d, t)) {
                bad++;
                List<String> sug = issues.size() < MAX_SUGGEST_ISSUES && maxSuggestions > 0 ? d.suggest(t, maxSuggestions) : List.of();
                issues.add(new Issue(t, m.start(), t.length(), sug));
            }
        }
        double hit = checked == 0 ? 1.0 : (checked - bad) / (double) checked;
        return new Result(lang, tokens, checked, bad, Math.round(hit * 10000) / 10000.0, truncated, issues);
    }

    /** Share of the words that are in the dictionary: a quick measure of whether text is real language (OCR output, a page with a damaged text layer ...). */
    public double hitRate(String lang, String text) { return check(lang, text, 0).hitRate(); }

    public List<String> stems(String lang, String word) { return dictionaries.get(lang).stems(word); }

    public List<String> suggest(String lang, String word, int max) { return dictionaries.get(lang).suggest(word, max); }
}
