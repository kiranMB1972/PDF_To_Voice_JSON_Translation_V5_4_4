package com.org.coastal.engine;

/** One call to a language model that answers a prompt with text. Two implementations: Spring AI (web layer) and a plain HTTP call to Ollama (fallback, and what the tests use). */
public interface LlmPort {

    String complete(String prompt);

    /** Shown in the status page, for example "Spring AI (Ollama, model llama3.1)". */
    String describe();
}
