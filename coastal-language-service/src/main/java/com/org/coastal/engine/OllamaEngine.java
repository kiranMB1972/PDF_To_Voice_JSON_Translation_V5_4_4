package com.org.coastal.engine;

import com.org.coastal.core.CoastalCatalog;

/** A local LLM (Ollama). The last resort for Tulu, Sanskrit, Konkani, Arabic, Persian: quality varies a lot, so every result is marked experimental. */
public class OllamaEngine implements TranslateEngine {

    private final LlmPort llm;
    private final String model;
    private final boolean enabled;

    public OllamaEngine(LlmPort llm, String model, boolean enabled) {
        this.llm = llm;
        this.model = model == null || model.isBlank() ? "llama3.1" : model;
        this.enabled = enabled;
    }

    /** The plain-HTTP form (what the tests use). */
    public OllamaEngine(HttpPort http, String baseUrl, String model, boolean enabled) {
        this(new HttpOllamaPort(http, baseUrl, model), model, enabled);
    }

    @Override public String id() { return "ollama"; }

    @Override public String label() { return "Local AI: " + (llm == null ? "not set up" : llm.describe()) + " (experimental)"; }

    @Override public boolean configured() { return enabled; }

    @Override public String howToEnable() { return "Install Ollama, run 'ollama pull " + model + "' and keep it running (coastal.ollama.enabled=true)."; }

    @Override public boolean experimental() { return true; }

    /** A language model can attempt ANY pair of the languages of the application (quality varies; it is the last engine tried). */
    @Override
    public boolean supports(String from, String to) {
        return CoastalCatalog.known(to) && (Engines.auto(from) || CoastalCatalog.known(from));
    }

    @Override public int maxChars() { return 2500; }

    static String prompt(String text, String from, String to) {
        String target = CoastalCatalog.englishName(to);
        String extra = switch (to) {
            case "tcy" -> " Write Tulu in the Kannada script (as in Tulu Wikipedia). If you do not know a Tulu word, keep the Kannada word. Do not write Kannada sentences when a Tulu form exists.";
            case "sa" -> " Write classical Sanskrit in the Devanagari script.";
            case "kok" -> " Write Konkani in the Devanagari script.";
            case "ar" -> " Write Modern Standard Arabic.";
            case "fa" -> " Write standard Persian (Farsi) in the Persian alphabet.";
            case "kn", "ta", "te", "ml", "ur", "hi", "mr" -> " Write natural " + target + " in its own script.";
            default -> "";
        };
        return "You are a careful translator for school children." + " Translate the text" + (Engines.auto(from) ? "" : " from " + CoastalCatalog.englishName(from))
                + " into " + target + "." + extra + " Answer with the translation only - no notes, no quotation marks.\n\nText:\n" + text;
    }

    @Override
    public String translate(String text, String from, String to) {
        if (llm == null) {
            throw new com.org.coastal.core.CoastalException(com.org.coastal.core.CoastalException.UNREACHABLE, 503, "No local AI is set up", "Install Ollama and keep it running.");
        }
        return llm.complete(prompt(text, from, to));
    }
}
