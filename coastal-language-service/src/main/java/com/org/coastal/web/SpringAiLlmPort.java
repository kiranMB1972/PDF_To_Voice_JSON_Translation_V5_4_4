package com.org.coastal.web;

import com.org.coastal.core.CoastalException;
import com.org.coastal.engine.LlmPort;
import org.springframework.ai.chat.client.ChatClient;

/** The local AI through Spring AI's ChatClient (Ollama starter): model, address, retries and timeouts come from spring.ai.* in application.yml. */
public class SpringAiLlmPort implements LlmPort {

    private final ChatClient client;
    private final String model;

    public SpringAiLlmPort(ChatClient.Builder builder, String model) {
        this.client = builder.build();
        this.model = model;
    }

    @Override
    public String complete(String prompt) {
        try {
            String r = client.prompt().user(prompt).call().content();
            if (r == null || r.isBlank()) {
                throw new CoastalException(CoastalException.ENGINE_ERROR, 502, "The local AI returned an empty answer", "Is the model '" + model + "' pulled? Try again.");
            }
            return r.strip();
        } catch (CoastalException e) {
            throw e;
        } catch (RuntimeException e) {
            throw new CoastalException(CoastalException.UNREACHABLE, 503, "The local AI (Spring AI / Ollama) did not answer: " + e.getClass().getSimpleName(),
                    "Install Ollama, run 'ollama pull " + model + "' and keep it running.", e);
        }
    }

    @Override
    public String describe() { return "Spring AI + Ollama (model " + model + ")"; }
}
