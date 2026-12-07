package com.org.coastal.web;

import com.org.coastal.engine.AzureEngine;
import com.org.coastal.engine.BatchTranslator;
import com.org.coastal.engine.CustomHttpEngine;
import com.org.coastal.engine.GtxEngine;
import com.org.coastal.engine.MyMemoryEngine;
import com.org.coastal.engine.GoogleEngine;
import com.org.coastal.engine.HttpOllamaPort;
import com.org.coastal.engine.HttpPort;
import com.org.coastal.engine.LlmPort;
import com.org.coastal.engine.OllamaEngine;
import com.org.coastal.engine.SarvamEngine;
import com.org.coastal.engine.TranslationChain;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@Configuration
public class CoastalConfig {

    @Bean
    public HttpPort httpPort() { return new JdkHttpPort(); }

    /** The local AI: Spring AI's ChatClient (Ollama starter) when it is there and switched on, else Ollama's plain HTTP API. */
    @Bean
    public LlmPort llmPort(HttpPort http, ObjectProvider<ChatClient.Builder> chat,
                           @Value("${coastal.ollama.use-spring-ai:true}") boolean useSpringAi,
                           @Value("${coastal.ollama.base-url:http://127.0.0.1:11434}") String ollamaBase,
                           @Value("${coastal.ollama.model:llama3.1}") String ollamaModel) {
        ChatClient.Builder builder = useSpringAi ? chat.getIfAvailable() : null;
        return builder != null ? new SpringAiLlmPort(builder, ollamaModel) : new HttpOllamaPort(http, ollamaBase, ollamaModel);
    }

    @Bean(destroyMethod = "shutdown")
    public ExecutorService batchExecutor() { return Executors.newVirtualThreadPerTaskExecutor(); }

    @Bean
    public BatchTranslator batchTranslator(TranslationChain chain, ExecutorService batchExecutor, @Value("${coastal.batch.max-parallel:6}") int maxParallel) {
        return new BatchTranslator(chain, batchExecutor, maxParallel);
    }

    @Bean
    public TranslationChain translationChain(HttpPort http, LlmPort llm,
                                             @Value("${sarvam.api-key:}") String sarvamKey,
                                             @Value("${cloud.sarvam.base-url:https://api.sarvam.ai}") String sarvamBase,
                                             @Value("${cloud.sarvam.translate-model:sarvam-translate:v1}") String sarvamModel,
                                             @Value("${cloud.azure.key:}") String azureKey,
                                             @Value("${cloud.azure.region:}") String azureRegion,
                                             @Value("${cloud.azure.endpoint:https://api.cognitive.microsofttranslator.com}") String azureEndpoint,
                                             @Value("${coastal.google.api-key:}") String googleKey,
                                             @Value("${coastal.google.base-url:https://translation.googleapis.com/language/translate/v2}") String googleBase,
                                             @Value("${coastal.ollama.enabled:true}") boolean ollamaOn,
                                             @Value("${coastal.ollama.model:llama3.1}") String ollamaModel,
                                             @Value("${coastal.mymemory.enabled:true}") boolean myMemoryOn,
                                             @Value("${coastal.gtx.enabled:true}") boolean gtxOn,
                                             @Value("${coastal.custom.url:}") String customUrl,
                                             @Value("${coastal.custom.languages:tcy}") String customLanguages) {
        Set<String> langs = new LinkedHashSet<>(Arrays.asList(customLanguages.trim().split("\\s*,\\s*")));
        return new TranslationChain(List.of(
                new CustomHttpEngine(http, customUrl, langs),
                new SarvamEngine(http, sarvamKey, sarvamBase, sarvamModel),
                new AzureEngine(http, azureKey, azureRegion, azureEndpoint),
                new GoogleEngine(http, googleKey, googleBase),
                new GtxEngine(http, "", gtxOn),
                new OllamaEngine(llm, ollamaModel, ollamaOn),
                new MyMemoryEngine(http, "", myMemoryOn)));
    }
}
