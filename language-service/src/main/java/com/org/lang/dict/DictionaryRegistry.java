package com.org.lang.dict;

import org.springframework.stereotype.Component;

import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executor;
import java.util.concurrent.Executors;

/** Loads the bundled dictionaries once, on first use or in the background at start-up (a 5 MB Malayalam list takes about a second). */
@Component
public class DictionaryRegistry {

    /** App language code -> display name. */
    public static final Map<String, String> LANGUAGES = new LinkedHashMap<>();
    static {
        LANGUAGES.put("kn", "Kannada"); LANGUAGES.put("ta", "Tamil"); LANGUAGES.put("te", "Telugu"); LANGUAGES.put("ml", "Malayalam"); LANGUAGES.put("ur", "Urdu");
        LANGUAGES.put("hi", "Hindi"); LANGUAGES.put("mr", "Marathi"); LANGUAGES.put("en", "English"); LANGUAGES.put("es", "Spanish"); LANGUAGES.put("fr", "French");
    }

    private final Map<String, CompletableFuture<HunspellDictionary>> loaded = new ConcurrentHashMap<>();
    private final Executor loader = Executors.newVirtualThreadPerTaskExecutor();
    private final String base;

    public DictionaryRegistry() { this("/dictionaries/"); }

    /** @param base classpath folder that holds one sub-folder per language (tests may point it elsewhere) */
    public DictionaryRegistry(String base) { this.base = base; }

    public boolean supports(String lang) { return lang != null && LANGUAGES.containsKey(lang); }

    /** The dictionary of a language, loaded if needed. Throws IllegalArgumentException for an unknown language. */
    public HunspellDictionary get(String lang) {
        if (!supports(lang)) throw new IllegalArgumentException("No dictionary for language '" + lang + "'. Available: " + LANGUAGES.keySet());
        try {
            return future(lang).join();
        } catch (java.util.concurrent.CompletionException e) {
            loaded.remove(lang);
            throw new IllegalStateException("The " + LANGUAGES.get(lang) + " dictionary could not be loaded: " + e.getCause().getMessage(), e.getCause());
        }
    }

    private CompletableFuture<HunspellDictionary> future(String lang) {
        return loaded.computeIfAbsent(lang, l -> CompletableFuture.supplyAsync(() -> read(l), loader));
    }

    private HunspellDictionary read(String lang) {
        try (InputStream aff = DictionaryRegistry.class.getResourceAsStream(base + lang + "/" + lang + ".aff");
             InputStream dic = DictionaryRegistry.class.getResourceAsStream(base + lang + "/" + lang + ".dic")) {
            if (aff == null || dic == null) throw new IOException("files " + base + lang + "/" + lang + ".aff/.dic are missing");
            return HunspellDictionary.load(lang, aff, dic);
        } catch (IOException e) {
            throw new IllegalStateException(e.getMessage(), e);
        }
    }

    /** Starts loading every dictionary in the background (call once at start-up). */
    public void preloadAll() { LANGUAGES.keySet().forEach(this::future); }

    public List<Map<String, Object>> info() {
        List<Map<String, Object>> out = new ArrayList<>();
        for (Map.Entry<String, String> e : LANGUAGES.entrySet()) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("code", e.getKey()); m.put("name", e.getValue());
            CompletableFuture<HunspellDictionary> f = loaded.get(e.getKey());
            boolean ready = f != null && f.isDone() && !f.isCompletedExceptionally();
            m.put("loaded", ready);
            if (ready) { HunspellDictionary d = f.join(); m.put("words", d.wordCount()); m.put("affixRules", d.ruleCount()); }
            out.add(m);
        }
        return out;
    }
}
