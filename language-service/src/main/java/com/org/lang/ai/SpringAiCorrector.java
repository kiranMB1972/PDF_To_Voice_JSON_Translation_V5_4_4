package com.org.lang.ai;

import com.org.lang.spell.SpellService;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Optional;

/** The Spring AI side: a ChatClient (Ollama by default, free and local) that rewrites text using the dictionary's findings. Switched on with lang.ai.enabled=true. */
@Component
@ConditionalOnProperty(prefix = "lang.ai", name = "enabled", havingValue = "true")
public class SpringAiCorrector implements ProofreadService.Corrector {

    private final ChatClient chat;

    public SpringAiCorrector(ChatClient.Builder builder) {
        this.chat = builder.build();
    }

    @Override
    public Optional<String> correct(String lang, String languageName, String text, List<SpellService.Issue> issues) {
        StringBuilder hints = new StringBuilder();
        for (SpellService.Issue i : issues) {
            if (hints.length() > 1500) break;
            hints.append("- ").append(i.word()).append(i.suggestions().isEmpty() ? "" : "  (dictionary suggests: " + String.join(", ", i.suggestions()) + ")").append('\n');
        }
        String system = "You are a careful " + languageName + " proofreader. Correct ONLY spelling and grammar mistakes. "
                + "Keep the meaning, the writing system (do not transliterate), every number and the line breaks. Never translate. Never explain. "
                + "Answer with the corrected text and nothing else.";
        String user = "Words that the dictionary does not know:\n" + hints + "\nText:\n" + text;
        String answer = chat.prompt().system(system).user(user).call().content();
        return Optional.ofNullable(answer).map(String::strip).filter(s -> !s.isEmpty());
    }
}
