package com.org.lang.dict;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.Charset;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.regex.Pattern;

/**
 * A small, dependency-free implementation of the part of Hunspell that the spelling dictionaries of this project use:
 * <ul>
 *   <li>.dic word lists with flags (FLAG char / long / num / UTF-8), morphological fields ignored</li>
 *   <li>.aff prefix and suffix rules (PFX / SFX) with strip, add, condition, cross-product and ONE level of continuation flags</li>
 *   <li>NEEDAFFIX / PSEUDOROOT, ONLYINCOMPOUND, FORBIDDENWORD, KEEPCASE, NOSUGGEST, TRY</li>
 *   <li>case rules: lower, Capitalised and ALL CAPS forms</li>
 *   <li>spell(), stems() and suggest() (edit distance 1 checked through spell(), then a banded edit distance 2 over the word list)</li>
 * </ul>
 * Compounding, REP / MAP tables and conversion tables are NOT implemented (none of the bundled dictionaries needs them for correct accept / reject).
 * Everything is normalised to Unicode NFC on both sides, so a word typed in either composed or decomposed form is found.
 */
public final class HunspellDictionary {

    private enum FlagMode { CHAR, LONG, NUM }

    private record Rule(boolean prefix, String flag, boolean cross, String strip, String add, Pattern cond, Set<String> cont, boolean needAffix) { }

    private static final String[] NO_FLAGS = new String[0];

    private final String name;
    private FlagMode flagMode = FlagMode.CHAR;
    private Charset charset = java.nio.charset.StandardCharsets.UTF_8;
    private String needAffix = null, forbidden = null, keepCase = null, onlyCompound = null, noSuggest = null;
    private String tryChars = "";
    private final Map<String, String[]> words = new HashMap<>();
    private final Map<String, Boolean> crossByFlag = new HashMap<>();
    private final Map<Character, List<Rule>> sfxByLast = new HashMap<>(), pfxByFirst = new HashMap<>();
    private final List<Rule> sfxEmpty = new ArrayList<>(), pfxEmpty = new ArrayList<>();
    private volatile Map<Integer, List<String>> byLength;
    private volatile char[] alphabet;

    private HunspellDictionary(String name) { this.name = name; }

    public String name() { return name; }

    public int wordCount() { return words.size(); }

    public int ruleCount() { return sfxEmpty.size() + pfxEmpty.size() + sfxByLast.values().stream().mapToInt(List::size).sum() + pfxByFirst.values().stream().mapToInt(List::size).sum(); }

    // ------------------------------------------------------------------------------------------------------------ loading

    public static HunspellDictionary load(String name, InputStream aff, InputStream dic) throws IOException {
        HunspellDictionary d = new HunspellDictionary(name);
        d.readAff(aff.readAllBytes());
        d.readDic(dic.readAllBytes());
        return d;
    }

    private static String nfc(String s) { return Normalizer.normalize(s, Normalizer.Form.NFC); }

    private void readAff(byte[] bytes) throws IOException {
        // the encoding is declared inside the file (SET): read it as ISO-8859-1 first, only to find that line
        String probe = new String(bytes, java.nio.charset.StandardCharsets.ISO_8859_1);
        for (String line : probe.split("\\r?\\n")) {
            String t = line.strip();
            if (t.startsWith("SET")) {
                String[] p = t.split("\\s+");
                if (p.length > 1) {
                    try { charset = Charset.forName(p[1].equalsIgnoreCase("UTF8") ? "UTF-8" : p[1]); } catch (RuntimeException e) { charset = java.nio.charset.StandardCharsets.UTF_8; }
                }
                break;
            }
        }
        String text = new String(bytes, charset);
        if (!text.isEmpty() && text.charAt(0) == '\uFEFF') text = text.substring(1);
        for (String line : text.split("\\r?\\n")) {
            String t = line.strip();
            if (t.isEmpty() || t.startsWith("#")) continue;
            String[] p = t.split("\\s+");
            switch (p[0]) {
                case "FLAG" -> { if (p.length > 1) flagMode = p[1].equals("long") ? FlagMode.LONG : p[1].equals("num") ? FlagMode.NUM : FlagMode.CHAR; }
                case "TRY" -> { if (p.length > 1) tryChars = nfc(p[1]); }
                case "NEEDAFFIX", "PSEUDOROOT" -> { if (p.length > 1) needAffix = p[1]; }
                case "FORBIDDENWORD" -> { if (p.length > 1) forbidden = p[1]; }
                case "KEEPCASE" -> { if (p.length > 1) keepCase = p[1]; }
                case "ONLYINCOMPOUND" -> { if (p.length > 1) onlyCompound = p[1]; }
                case "NOSUGGEST" -> { if (p.length > 1) noSuggest = p[1]; }
                case "PFX", "SFX" -> addAffixLine(p[0].equals("PFX"), p);
                default -> { }
            }
        }
    }

    private List<String> flags(String s) {
        List<String> out = new ArrayList<>();
        if (s == null || s.isEmpty()) return out;
        switch (flagMode) {
            case NUM -> { for (String x : s.split(",")) if (!x.isBlank()) out.add(x.strip()); }
            case LONG -> { for (int i = 0; i + 1 < s.length(); i += 2) out.add(s.substring(i, i + 2)); }
            default -> s.codePoints().forEach(c -> out.add(new String(Character.toChars(c))));
        }
        return out;
    }

    private void addAffixLine(boolean prefix, String[] p) {
        // header:  SFX A Y 12     rule:  SFX A strip add[/cont] condition [morph]
        if (p.length == 4 && (p[2].equals("Y") || p[2].equals("N")) && p[3].matches("\\d+")) {
            crossByFlag.put((prefix ? "P" : "S") + p[1], p[2].equals("Y"));
            return;
        }
        if (p.length < 4) return;
        String flag = p[1], strip = p[2].equals("0") ? "" : nfc(p[2]), addRaw = p[3], condRaw = p.length > 4 ? p[4] : ".";
        Set<String> cont = Collections.emptySet();
        int slash = addRaw.indexOf('/');
        String add = addRaw;
        if (slash >= 0) {
            add = addRaw.substring(0, slash);
            cont = new HashSet<>(flags(addRaw.substring(slash + 1)));
        }
        add = add.equals("0") ? "" : nfc(add);
        Pattern cond = condition(prefix, nfc(condRaw));
        boolean cross = crossByFlag.getOrDefault((prefix ? "P" : "S") + flag, true);
        boolean needs = needAffix != null && cont.contains(needAffix);
        Rule r = new Rule(prefix, flag, cross, strip, add, cond, cont, needs);
        if (prefix) {
            if (add.isEmpty()) pfxEmpty.add(r); else pfxByFirst.computeIfAbsent(add.charAt(0), k -> new ArrayList<>()).add(r);
        } else {
            if (add.isEmpty()) sfxEmpty.add(r); else sfxByLast.computeIfAbsent(add.charAt(add.length() - 1), k -> new ArrayList<>()).add(r);
        }
    }

    /** Hunspell conditions: characters, "." and [...] / [^...] groups; null means "always". */
    private static Pattern condition(boolean prefix, String c) {
        if (c.equals(".")) return null;
        StringBuilder sb = new StringBuilder(prefix ? "^" : "");
        for (int i = 0; i < c.length(); ) {
            int cp = c.codePointAt(i);
            if (cp == '[') {
                int end = c.indexOf(']', i);
                if (end < 0) end = c.length() - 1;
                sb.append('[');
                String body = c.substring(i + 1, end);
                if (body.startsWith("^")) { sb.append('^'); body = body.substring(1); }
                body.codePoints().forEach(x -> { if ("\\[]^-&".indexOf(x) >= 0) sb.append('\\'); sb.appendCodePoint(x); });
                sb.append(']');
                i = end + 1;
            } else {
                if (cp == '.') sb.append('.'); else sb.append(Pattern.quote(new String(Character.toChars(cp))));
                i += Character.charCount(cp);
            }
        }
        if (!prefix) sb.append('$');
        return Pattern.compile(sb.toString());
    }

    private void readDic(byte[] bytes) {
        String text = new String(bytes, charset);
        if (!text.isEmpty() && text.charAt(0) == '\uFEFF') text = text.substring(1);
        boolean first = true;
        Map<String, String[]> shared = new HashMap<>();
        for (String line : text.split("\\r?\\n")) {
            if (line.isBlank()) continue;
            if (first) { first = false; if (line.strip().matches("\\d+")) continue; }
            String entry = line.strip();
            int tab = entry.indexOf('\t');
            if (tab >= 0) entry = entry.substring(0, tab);
            java.util.regex.Matcher m = MORPH.matcher(entry);
            if (m.find()) entry = entry.substring(0, m.start());
            String word = entry, fl = "";
            int slash = indexOfUnescaped(entry, '/');
            if (slash > 0) { word = entry.substring(0, slash); fl = entry.substring(slash + 1); }
            word = nfc(word.replace("\\/", "/"));
            if (word.isEmpty()) continue;
            String[] fs = fl.isEmpty() ? NO_FLAGS : shared.computeIfAbsent(fl, k -> flags(k).toArray(new String[0]));
            String[] old = words.get(word);
            if (old == null) words.put(word, fs);
            else if (fs.length > 0) { Set<String> u = new LinkedHashSet<>(Arrays.asList(old)); u.addAll(Arrays.asList(fs)); words.put(word, u.toArray(new String[0])); }
        }
    }

    private static final Pattern MORPH = Pattern.compile("\\s[a-z]{2}:");

    private static int indexOfUnescaped(String s, char c) {
        for (int i = 0; i < s.length(); i++) {
            if (s.charAt(i) == '\\') { i++; continue; }
            if (s.charAt(i) == c) return i;
        }
        return -1;
    }

    // ------------------------------------------------------------------------------------------------------------ lookup

    private static boolean has(String[] flags, String f) {
        if (f == null) return false;
        for (String x : flags) if (x.equals(f)) return true;
        return false;
    }

    private boolean matches(Rule r, String stem) { return r.cond == null || (r.prefix ? r.cond.matcher(stem).find() : r.cond.matcher(stem).find()); }

    /** Looks for {@code form} as a dictionary word or as root + affixes. Collects the roots when {@code roots} is not null, otherwise stops at the first hit. */
    private boolean find(String form, Set<String> roots) {
        boolean found = false;
        String[] direct = words.get(form);
        if (direct != null) {
            if (has(direct, forbidden)) return false;
            if (!has(direct, needAffix) && !has(direct, onlyCompound)) { if (roots == null) return true; roots.add(form); found = true; }
        }
        // suffixes
        List<Rule> sfx = new ArrayList<>(sfxEmpty);
        if (!form.isEmpty()) { List<Rule> l = sfxByLast.get(form.charAt(form.length() - 1)); if (l != null) sfx.addAll(l); }
        for (Rule r : sfx) {
            if (!form.endsWith(r.add) || form.length() < r.add.length()) continue;
            String stem = form.substring(0, form.length() - r.add.length()) + r.strip;
            if (stem.isEmpty() || !matches(r, stem)) continue;
            String[] f = words.get(stem);
            if (f != null && has(f, r.flag) && !has(f, forbidden) && !has(f, onlyCompound)) { if (roots == null) return true; roots.add(stem); found = true; }
            // second suffix: the stem is itself root + inner suffix whose continuation flags allow this rule
            for (Rule in : candidatesSfx(stem)) {
                if (!in.cont.contains(r.flag) || !stem.endsWith(in.add)) continue;
                String root = stem.substring(0, stem.length() - in.add.length()) + in.strip;
                if (root.isEmpty() || !matches(in, root)) continue;
                String[] g = words.get(root);
                if (g != null && has(g, in.flag) && !has(g, forbidden)) { if (roots == null) return true; roots.add(root); found = true; }
            }
        }
        // prefixes (and prefix + suffix)
        List<Rule> pfx = new ArrayList<>(pfxEmpty);
        if (!form.isEmpty()) { List<Rule> l = pfxByFirst.get(form.charAt(0)); if (l != null) pfx.addAll(l); }
        for (Rule p : pfx) {
            if (!form.startsWith(p.add)) continue;
            String stem = p.strip + form.substring(p.add.length());
            if (stem.isEmpty() || !matches(p, stem)) continue;
            String[] f = words.get(stem);
            if (f != null && has(f, p.flag) && !has(f, forbidden) && !has(f, onlyCompound)) { if (roots == null) return true; roots.add(stem); found = true; }
            // second prefix: the stem is itself root with an inner prefix whose continuation flags allow this outer prefix (French elision: d' + prefix + root)
            for (Rule in : candidatesPfx(stem)) {
                if (!in.cont.contains(p.flag) || !stem.startsWith(in.add)) continue;
                String root = in.strip + stem.substring(in.add.length());
                if (root.isEmpty() || !matches(in, root)) continue;
                String[] g = words.get(root);
                if (g != null && has(g, in.flag) && !has(g, forbidden)) { if (roots == null) return true; roots.add(root); found = true; }
                if (in.cross) {                                              // outer prefix + inner prefix + suffix on the root
                    for (Rule sf : candidatesSfx(root)) {
                        if (!sf.cross || !root.endsWith(sf.add)) continue;
                        String r2 = root.substring(0, root.length() - sf.add.length()) + sf.strip;
                        if (r2.isEmpty() || !matches(sf, r2)) continue;
                        String[] h = words.get(r2);
                        if (h != null && has(h, sf.flag) && has(h, in.flag) && !has(h, forbidden)) { if (roots == null) return true; roots.add(r2); found = true; }
                    }
                }
            }
            if (!p.cross) continue;
            for (Rule s : candidatesSfx(stem)) {
                if (!s.cross || !stem.endsWith(s.add)) continue;
                String root = stem.substring(0, stem.length() - s.add.length()) + s.strip;
                if (root.isEmpty() || !matches(s, root)) continue;
                String[] g = words.get(root);
                if (g != null && has(g, s.flag) && has(g, p.flag) && !has(g, forbidden)) { if (roots == null) return true; roots.add(root); found = true; }
            }
        }
        return found;
    }

    private List<Rule> candidatesPfx(String s) {
        List<Rule> out = new ArrayList<>(pfxEmpty);
        if (!s.isEmpty()) { List<Rule> l = pfxByFirst.get(s.charAt(0)); if (l != null) out.addAll(l); }
        return out;
    }

    private List<Rule> candidatesSfx(String s) {
        List<Rule> out = new ArrayList<>(sfxEmpty);
        if (!s.isEmpty()) { List<Rule> l = sfxByLast.get(s.charAt(s.length() - 1)); if (l != null) out.addAll(l); }
        return out;
    }

    private static boolean isAllCaps(String w) { boolean letter = false; for (int i = 0; i < w.length(); ) { int c = w.codePointAt(i); i += Character.charCount(c); if (Character.isLetter(c)) { letter = true; if (!Character.isUpperCase(c) && !Character.isTitleCase(c)) return false; } } return letter; }
    private static boolean isCapitalised(String w) { int c = w.codePointAt(0); return Character.isUpperCase(c) || Character.isTitleCase(c); }
    private static String capitalise(String w) { int c = w.codePointAt(0), n = Character.charCount(c); return new String(Character.toChars(Character.toTitleCase(c))) + w.substring(n); }

    private List<String> caseForms(String w) {
        List<String> forms = new ArrayList<>(3);
        forms.add(w);
        if (w.isEmpty()) return forms;
        String lower = w.toLowerCase(Locale.ROOT);
        if (isAllCaps(w) && w.codePointCount(0, w.length()) > 1) { forms.add(capitalise(lower)); forms.add(lower); }
        else if (isCapitalised(w)) forms.add(lower);
        return forms;
    }

    /** True when the word is acceptable: in the dictionary, or a dictionary root with affixes. Numbers and strings without letters are always accepted. */
    public boolean spell(String word) {
        if (word == null) return true;
        String w = nfc(word.strip());
        if (w.isEmpty() || w.codePoints().noneMatch(Character::isLetter)) return true;
        if (w.codePoints().anyMatch(Character::isDigit)) return true;
        for (String f : caseForms(w)) if (find(f, null)) return true;
        return false;
    }

    /** The dictionary roots a word comes from (empty when the word is unknown). */
    public List<String> stems(String word) {
        String w = nfc(word.strip());
        Set<String> roots = new LinkedHashSet<>();
        for (String f : caseForms(w)) find(f, roots);
        return new ArrayList<>(roots);
    }

    // ------------------------------------------------------------------------------------------------------------ suggestions

    private char[] alphabet() {
        char[] a = alphabet;
        if (a == null) {
            Set<Character> set = new java.util.TreeSet<>();
            for (char c : tryChars.toCharArray()) set.add(c);
            int n = 0;
            for (String w : words.keySet()) {
                if (n++ > 6000) break;
                for (char c : w.toCharArray()) if (Character.isLetter(c) || Character.getType(c) == Character.NON_SPACING_MARK || Character.getType(c) == Character.COMBINING_SPACING_MARK) set.add(c);
            }
            a = new char[set.size()];
            int i = 0;
            for (char c : set) a[i++] = c;
            alphabet = a;
        }
        return a;
    }

    private boolean suggestable(String w) {
        String[] f = words.get(w);
        return f == null || !has(f, noSuggest);
    }

    /** Up to {@code max} corrections, nearest first. */
    public List<String> suggest(String word, int max) {
        String w = nfc(word.strip());
        if (w.isEmpty() || spell(w)) return List.of();
        Map<String, Integer> found = new HashMap<>();
        char[] alpha = alphabet();
        int n = w.length();
        // candidates with a rank: swapped neighbours (1), one missing letter (2), one wrong letter (3), one extra letter (4)
        List<String> cand = new ArrayList<>();
        List<Integer> rank = new ArrayList<>();
        for (int i = 0; i + 1 < n; i++) { cand.add(w.substring(0, i) + w.charAt(i + 1) + w.charAt(i) + w.substring(i + 2)); rank.add(1); }
        for (int i = 0; i < n; i++) for (char c : alpha) if (c != w.charAt(i)) { cand.add(w.substring(0, i) + c + w.substring(i + 1)); rank.add(3); }
        for (int i = 0; i < n; i++) { cand.add(w.substring(0, i) + w.substring(i + 1)); rank.add(4); }
        for (int i = 0; i <= n; i++) for (char c : alpha) { cand.add(w.substring(0, i) + c + w.substring(i)); rank.add(2); }
        for (int k = 0; k < cand.size(); k++) {
            String c = cand.get(k);
            if (c.isEmpty() || found.containsKey(c)) continue;
            boolean ok = false;
            for (String f : caseForms(c)) if (find(f, null)) { ok = true; break; }
            if (ok && suggestable(c.toLowerCase(Locale.ROOT))) found.put(c, rank.get(k));
        }
        if (found.size() < 3 && n >= 3) {
            for (int len = Math.max(1, n - 2); len <= n + 2; len++) {
                for (String r : bucket(len)) {
                    if (found.containsKey(r)) continue;
                    int d = bounded(w.toLowerCase(Locale.ROOT), r.toLowerCase(Locale.ROOT), 2);
                    if (d <= 2 && suggestable(r)) found.put(r, 10 + d);
                }
                if (found.size() > 60) break;
            }
        }
        List<Map.Entry<String, Integer>> list = new ArrayList<>(found.entrySet());
        list.sort((a, b) -> {
            int c = Integer.compare(a.getValue(), b.getValue());
            if (c != 0) return c;
            c = Integer.compare(prefix(w, b.getKey()), prefix(w, a.getKey()));
            if (c != 0) return c;
            c = Integer.compare(Math.abs(a.getKey().length() - n), Math.abs(b.getKey().length() - n));
            return c != 0 ? c : a.getKey().compareTo(b.getKey());
        });
        List<String> out = new ArrayList<>();
        for (Map.Entry<String, Integer> e : list) { out.add(matchCase(w, e.getKey())); if (out.size() >= max) break; }
        return out;
    }

    private static String matchCase(String original, String s) {
        if (isAllCaps(original) && original.length() > 1) return s.toUpperCase(Locale.ROOT);
        if (isCapitalised(original) && !s.isEmpty()) return capitalise(s);
        return s;
    }

    private static int prefix(String a, String b) { int i = 0; while (i < a.length() && i < b.length() && a.charAt(i) == b.charAt(i)) i++; return i; }

    private List<String> bucket(int len) {
        Map<Integer, List<String>> m = byLength;
        if (m == null) {
            Map<Integer, List<String>> t = new TreeMap<>();
            for (String w : words.keySet()) t.computeIfAbsent(w.length(), k -> new ArrayList<>()).add(w);
            byLength = m = t;
        }
        return m.getOrDefault(len, List.of());
    }

    /** Levenshtein distance with an early exit once it must exceed {@code limit}. */
    static int bounded(String a, String b, int limit) {
        int n = a.length(), m = b.length();
        if (Math.abs(n - m) > limit) return limit + 1;
        int[] prev = new int[m + 1], cur = new int[m + 1];
        for (int j = 0; j <= m; j++) prev[j] = j;
        for (int i = 1; i <= n; i++) {
            cur[0] = i;
            int rowMin = cur[0];
            for (int j = 1; j <= m; j++) {
                int cost = a.charAt(i - 1) == b.charAt(j - 1) ? 0 : 1;
                cur[j] = Math.min(Math.min(cur[j - 1] + 1, prev[j] + 1), prev[j - 1] + cost);
                if (cur[j] < rowMin) rowMin = cur[j];
            }
            if (rowMin > limit) return limit + 1;
            int[] t = prev; prev = cur; cur = t;
        }
        return prev[m];
    }

    /** All the words of the dictionary roots (used by tests and by the quality check to measure a sample). */
    public Set<String> roots() { return Collections.unmodifiableSet(words.keySet()); }
}
