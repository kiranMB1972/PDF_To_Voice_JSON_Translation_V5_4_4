package com.org.pdfplatform.translate;

import com.fasterxml.jackson.databind.JsonNode;
import com.org.pdfplatform.exception.TranslationUnavailableException;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpStatusCodeException;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.io.IOException;
import java.net.ConnectException;
import java.net.SocketTimeoutException;
import java.net.http.HttpConnectTimeoutException;
import java.net.http.HttpTimeoutException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Plain REST client for a local Ollama server (POST /api/generate). Replaces the Spring AI 1.0.0-M6 milestone
 * starter of the earlier build: same Ollama, no milestone repository, and every failure is reported honestly.
 */
@Component
public class OllamaClient {

    private final RestClient rest;
    private final RestClient probe;
    private final String model;
    private final String baseUrl;

    public OllamaClient(@Qualifier("ollamaRest") RestClient rest, @Qualifier("ollamaProbe") RestClient probe,
                        @Value("${translate.ollama.model:llama3.1}") String model,
                        @Value("${translate.ollama.base-url:http://127.0.0.1:11434}") String baseUrl) {
        this.rest = rest;
        this.probe = probe;
        this.model = model;
        this.baseUrl = baseUrl;
    }

    public String getModel() { return model; }

    public String getBaseUrl() { return baseUrl; }

    /** True when the server answers; false otherwise (never throws). */
    public boolean isAvailable() {
        try {
            probe.get().uri("/api/tags").retrieve().toBodilessEntity();
            return true;
        } catch (RuntimeException e) {
            return false;
        }
    }

    public String generate(String prompt) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("model", model);
        body.put("prompt", prompt);
        body.put("stream", false);
        body.put("keep_alive", "30m");                       // keep the model in memory: the slow first load happens once, not on every page
        body.put("options", Map.of("temperature", 0.2));
        try {
            JsonNode json = rest.post().uri("/api/generate").contentType(MediaType.APPLICATION_JSON)
                    .body(body).retrieve().body(JsonNode.class);
            String text = json == null ? null : json.path("response").asText(null);
            if (text == null || text.isBlank()) {
                throw new TranslationUnavailableException("The translation engine returned an empty answer",
                        "Try again, or use a larger model (ollama pull " + model + ").", null);
            }
            return text;
        } catch (TranslationUnavailableException e) {
            throw e;
        } catch (HttpStatusCodeException e) {
            if (e.getStatusCode().value() == 404) {
                throw new TranslationUnavailableException("Model '" + model + "' is not installed in Ollama",
                        "Run:  ollama pull " + model, e);
            }
            throw new TranslationUnavailableException("The translation engine answered HTTP " + e.getStatusCode().value(),
                    "Check the Ollama window for errors.", e);
        } catch (ResourceAccessException e) {
            throw unreachable(e);
        } catch (RestClientException e) {
            throw new TranslationUnavailableException("The translation engine could not be used: " + e.getMessage(),
                    "Check that Ollama is running at " + baseUrl, e);
        }
    }

    /**
     * Names of the models installed in Ollama (GET /api/tags), or null when that could not be read. Used only for the status chip.
     */
    public List<String> installedModels() {
        try {
            JsonNode json = probe.get().uri("/api/tags").retrieve().body(JsonNode.class);
            List<String> names = new ArrayList<>();
            if (json != null) {
                for (JsonNode m : json.path("models")) {
                    String n = m.path("name").asText("");
                    if (!n.isBlank()) {
                        names.add(n);
                    }
                }
            }
            return names;
        } catch (RuntimeException e) {
            return null;
        }
    }

    /** True when `model` (with or without a ":tag") is among the installed names. */
    public static boolean hasModel(List<String> installed, String model) {
        if (installed == null || model == null) {
            return false;
        }
        String wanted = model.contains(":") ? model : model + ":latest";
        for (String n : installed) {
            if (n.equalsIgnoreCase(model) || n.equalsIgnoreCase(wanted)) {
                return true;
            }
        }
        return false;
    }

    /**
     * A failed call is only "not running" when nothing answered at the address. A call that connected but then timed out or was
     * cut means Ollama IS running (typically still loading the model, or the page is long for this CPU) - saying "not running"
     * there sent people to start something that was already started.
     */
    private TranslationUnavailableException unreachable(ResourceAccessException e) {
        boolean refused = false, connectTimeout = false, readTimeout = false;
        for (Throwable t = e; t != null; t = t.getCause() == t ? null : t.getCause()) {
            if (t instanceof HttpConnectTimeoutException) {
                connectTimeout = true;
            } else if (t instanceof ConnectException) {
                refused = true;
            } else if (t instanceof HttpTimeoutException || t instanceof SocketTimeoutException) {
                readTimeout = true;
            }
        }
        if (readTimeout && !refused && !connectTimeout) {
            return new TranslationUnavailableException("Ollama is running but did not finish in time",
                    "The first request after a start loads the model (about 5 GB) and can take a minute or two on a CPU. Wait and press Play again, "
                            + "or use a smaller model:  ollama pull llama3.2  (then set translate.ollama.model in application.yml).", e, true);
        }
        if (!refused && !connectTimeout && e.getCause() instanceof IOException io && io.getMessage() != null
                && !(io instanceof java.net.UnknownHostException)) {
            return new TranslationUnavailableException("The translation engine (Ollama) closed the connection: " + io.getMessage(),
                    "Check the Ollama window for errors, then press Play again. Address used: " + baseUrl, e);
        }
        return new TranslationUnavailableException("The translation engine (Ollama) is not running",
                "Start it:  ollama serve   then:  ollama pull " + model + "   (free, runs on this computer). Address used: " + baseUrl, e);
    }
}
