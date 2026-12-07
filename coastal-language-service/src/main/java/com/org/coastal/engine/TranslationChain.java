package com.org.coastal.engine;

import com.org.coastal.core.CoastalCatalog;
import com.org.coastal.core.CoastalException;
import com.org.coastal.core.CoastalLanguage;
import com.org.coastal.core.TextSplitter;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Tries the engines that suit a language one after the other until one answers. For a language with no real engine (Tulu) the text is
 * translated into Kannada instead - the script Tulu is written in and the voice that reads it - and the answer says so.
 */
public class TranslationChain {

    public record Attempt(String engine, boolean ok, String code, String message, long millis) { }

    public record Result(String translation, String engine, boolean experimental, String fallbackLanguage, List<Attempt> attempts, List<String> warnings, boolean pivot) {
        public Result(String translation, String engine, boolean experimental, String fallbackLanguage, List<Attempt> attempts, List<String> warnings) {
            this(translation, engine, experimental, fallbackLanguage, attempts, warnings, false);
        }
    }

    /** How a pair can be served: engines that do it directly, engine pairs that do it through English, and engines that WOULD do it once they have a key. */
    public record Plan(String from, String to, List<String> direct, List<String> pivot, List<String> needsKey) {
        public boolean ready() { return !direct.isEmpty() || !pivot.isEmpty(); }
    }

    /** Pairs without a coastal language: Indian languages first through Sarvam, then Azure, Google, and the local AI last. */
    private static final List<String> GENERIC_ORDER = List.of("sarvam", "azure", "google", "gtx", "ollama");

    private final List<TranslateEngine> engines;

    public TranslationChain(List<TranslateEngine> engines) { this.engines = List.copyOf(engines); }

    public List<TranslateEngine> engines() { return engines; }

    public Result translate(String text, String from, String to, String preferred) {
        String f = norm(from), t = norm(to);
        if (text == null || text.isBlank()) {
            throw new CoastalException(CoastalException.BAD_REQUEST, 400, "There is no text to translate", "This page has no readable text.");
        }
        if (!Engines.auto(f) && !CoastalCatalog.known(f) || !CoastalCatalog.known(t)) {
            throw new CoastalException(CoastalException.UNSUPPORTED, 400, "Unknown language " + (!CoastalCatalog.known(t) ? to : from),
                    "Use tcy, sa, kok, ar, fa or one of en kn ta te ml ur hi mr es fr.");
        }
        if (f.equals(t)) {
            return new Result(text, "none", false, null, List.of(), List.of());
        }
        List<Attempt> attempts = new ArrayList<>();
        Result r = run(text, f, t, preferred, attempts, false);                          // 1. real translation engines, directly
        if (r != null) {
            return r;
        }
        Result viaEnglish = pivot(text, f, t, preferred, attempts);                       // 2. through English (a real engine for at least one half)
        if (viaEnglish != null) {
            return viaEnglish;
        }
        r = run(text, f, t, preferred, attempts, true);                                   // 3. the local AI, directly: the last resort
        if (r != null) {
            return r;
        }
        if ("tcy".equals(t) && !"kn".equals(f)) {                                       // no Tulu engine answered: Kannada, the script and voice of Tulu
            Result kn = run(text, f, "kn", null, attempts, false);
            if (kn != null) {
                List<String> w = new ArrayList<>(kn.warnings());
                w.add("No Tulu translation engine answered, so this page is shown in Kannada (the script Tulu is written in; the Kannada voice reads it). Set up Google, Ollama or your own Tulu service - see HELPME.");
                return new Result(kn.translation(), kn.engine(), kn.experimental(), "kn", attempts, w);
            }
        }
        throw failure(f, t, attempts);
    }

    /** null = no engine succeeded; attempts are collected. */
    private Result run(String text, String from, String to, String preferred, List<Attempt> attempts, boolean experimentalOnly) {
        for (TranslateEngine e : candidates(from, to, preferred)) {
            if (e.experimental() != experimentalOnly) {
                continue;
            }
            long t0 = System.nanoTime();
            try {
                String out = translateAll(e, text, from, to);
                attempts.add(new Attempt(e.id(), true, "", "", (System.nanoTime() - t0) / 1_000_000));
                List<String> w = new ArrayList<>();
                if (e.experimental()) {
                    w.add("This translation was made by a local AI model and may contain mistakes - a teacher should check it.");
                }
                return new Result(out, e.id(), e.experimental(), null, attempts, w);
            } catch (CoastalException ex) {
                attempts.add(new Attempt(e.id(), false, ex.getCode(), ex.getMessage(), (System.nanoTime() - t0) / 1_000_000));
            }
        }
        return null;
    }

    /** from -> English -> to. Needs one engine for each half (they may be the same). Tried only when neither side is English. */
    private Result pivot(String text, String from, String to, String preferred, List<Attempt> attempts) {
        if (Engines.auto(from) || "en".equals(from) || "en".equals(to)) {
            return null;
        }
        int tries = 0;
        for (TranslateEngine a : candidates(from, "en", preferred)) {
            for (TranslateEngine b : candidates("en", to, preferred)) {
                if (a.experimental() && b.experimental()) {
                    continue;                                                           // two AI halves are worse than one direct AI attempt
                }
                if (tries++ >= 4) {
                    return null;
                }
                long t0 = System.nanoTime();
                try {
                    String mid = translateAll(a, text, from, "en");
                    String out = translateAll(b, mid, "en", to);
                    String id = a.id().equals(b.id()) ? a.id() + " (via English)" : a.id() + " + " + b.id() + " (via English)";
                    attempts.add(new Attempt(id, true, "", "", (System.nanoTime() - t0) / 1_000_000));
                    List<String> w = new ArrayList<>();
                    w.add("Translated through English (" + CoastalCatalog.englishName(from) + " -> English -> " + CoastalCatalog.englishName(to) + ").");
                    if (a.experimental() || b.experimental()) {
                        w.add("Part of this translation was made by a local AI model and may contain mistakes - a teacher should check it.");
                    }
                    return new Result(out, id, a.experimental() || b.experimental(), null, attempts, w, true);
                } catch (CoastalException ex) {
                    attempts.add(new Attempt(a.id() + " + " + b.id() + " (via English)", false, ex.getCode(), ex.getMessage(), (System.nanoTime() - t0) / 1_000_000));
                }
            }
        }
        return null;
    }

    /** What could serve this pair, with the keys that are set now (for the status page and the coverage matrix). */
    public Plan plan(String from, String to) {
        List<String> direct = new ArrayList<>();
        for (TranslateEngine e : candidates(from, to, null)) {
            direct.add(e.id());
        }
        List<String> pivot = new ArrayList<>();
        if (!"en".equals(from) && !"en".equals(to)) {
            List<TranslateEngine> a = candidates(from, "en", null), b = candidates("en", to, null);
            for (TranslateEngine x : a) {
                for (TranslateEngine y : b) {
                    pivot.add(x.id().equals(y.id()) ? x.id() : x.id() + "+" + y.id());
                }
            }
        }
        List<String> need = new ArrayList<>();
        for (String id : orderFor(from, to)) {
            for (TranslateEngine e : engines) {
                if (e.id().equals(id) && !e.configured() && e.supports(from, to)) {
                    need.add(id);
                }
            }
        }
        return new Plan(from, to, direct, pivot, need);
    }

    private static List<String> orderFor(String from, String to) {
        return CoastalCatalog.isCoastal(to) ? CoastalCatalog.find(to).map(CoastalLanguage::engineOrder).orElse(GENERIC_ORDER)
                : CoastalCatalog.isCoastal(from) ? CoastalCatalog.find(from).map(CoastalLanguage::engineOrder).orElse(GENERIC_ORDER) : GENERIC_ORDER;
    }

    List<TranslateEngine> candidates(String from, String to, String preferred) {
        List<String> order = orderFor(from, to);
        List<TranslateEngine> out = new ArrayList<>();
        for (String id : order) {
            for (TranslateEngine e : engines) {
                if (e.id().equals(id) && e.configured() && e.supports(from, to)) {
                    out.add(e);
                }
            }
        }
        if (preferred != null && !preferred.isBlank()) {
            for (int i = 0; i < out.size(); i++) {
                if (out.get(i).id().equals(preferred.trim().toLowerCase(Locale.ROOT))) {
                    out.add(0, out.remove(i));
                    break;
                }
            }
        }
        return out;
    }

    private static String translateAll(TranslateEngine e, String text, String from, String to) {
        StringBuilder sb = new StringBuilder();
        for (TextSplitter.Piece p : TextSplitter.split(text, e.maxChars())) {
            sb.append(e.translate(p.text(), from, to).strip()).append(p.after());
        }
        String s = sb.toString().stripTrailing();
        if (s.isBlank()) {
            throw new CoastalException(CoastalException.ENGINE_ERROR, 502, e.label() + " returned nothing", "Try again.");
        }
        return s;
    }

    private CoastalException failure(String from, String to, List<Attempt> attempts) {
        if (attempts.isEmpty()) {                                                         // nobody even tried: nothing is configured for this pair
            StringBuilder how = new StringBuilder();
            for (String id : orderFor(from, to)) {
                for (TranslateEngine e : engines) {
                    if (e.id().equals(id) && !e.configured() && e.supports(from, to)) {
                        how.append(how.length() > 0 ? "  OR  " : "").append(e.label()).append(": ").append(e.howToEnable());
                    }
                }
            }
            return new CoastalException(CoastalException.NO_ENGINE, 503, "No translation engine is set up for " + CoastalCatalog.englishName(from) + " -> " + CoastalCatalog.englishName(to),
                    how.length() == 0 ? "No engine supports this pair." : how.toString());
        }
        StringBuilder msg = new StringBuilder();
        for (Attempt a : attempts) {
            msg.append(msg.length() > 0 ? "; " : "").append(a.engine()).append(": ").append(a.message());
        }
        return new CoastalException(CoastalException.ALL_FAILED, 502, "Every translation engine failed (" + msg + ")", "Check the internet connection and the keys in config/cloud-secret.properties, then press Play again.");
    }

    private static String norm(String c) { return c == null ? "" : c.trim().toLowerCase(Locale.ROOT); }
}
