package com.org.coastal.engine;

import com.org.coastal.core.CoastalException;
import com.org.coastal.core.MiniJson;

import java.util.LinkedHashMap;
import java.util.Map;

/** Ollama's own HTTP API (POST /api/generate) - used when Spring AI is switched off or not on the class path. */
public class HttpOllamaPort implements LlmPort {

    private final HttpPort http;
    private final String base;
    private final String model;

    public HttpOllamaPort(HttpPort http, String baseUrl, String model) {
        this.http = http;
        this.base = (baseUrl == null || baseUrl.isBlank() ? "http://127.0.0.1:11434" : baseUrl).replaceAll("/+$", "");
        this.model = model == null || model.isBlank() ? "llama3.1" : model;
    }

    @Override
    public String complete(String prompt) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("model", model);
        body.put("prompt", prompt);
        body.put("stream", false);
        body.put("options", Map.of("temperature", 0.2));
        Object json = Engines.postJson(http, "Ollama", base + "/api/generate", Map.of(), body, 300000);
        String t = MiniJson.text(json, "response");
        if (t == null || t.isBlank()) {
            throw new CoastalException(CoastalException.ENGINE_ERROR, 502, "Ollama returned an empty answer", "Is the model '" + model + "' pulled? Try again.");
        }
        return t.strip();
    }

    @Override
    public String describe() { return "Ollama HTTP API (model " + model + ")"; }
}
