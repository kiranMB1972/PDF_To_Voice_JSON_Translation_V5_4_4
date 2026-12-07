package com.org.pdfplatform.translate;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

import java.net.http.HttpClient;
import java.time.Duration;

@Configuration
public class TranslateConfig {

    private RestClient build(String baseUrl, int connectMs, int readMs) {
        // HTTP/1.1 on purpose: the JDK client otherwise opens with an HTTP/2 "upgrade" that Ollama's server does not answer,
        // which surfaced as "Ollama is not running" even while it was running.
        HttpClient http = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).connectTimeout(Duration.ofMillis(connectMs)).build();
        JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(http);
        factory.setReadTimeout(Duration.ofMillis(readMs));
        return RestClient.builder().baseUrl(baseUrl).requestFactory(factory).build();
    }

    @Bean(name = "ollamaRest")
    public RestClient ollamaRest(@Value("${translate.ollama.base-url:http://127.0.0.1:11434}") String url,
                                 @Value("${translate.ollama.connect-timeout-ms:2000}") int connect,
                                 @Value("${translate.ollama.read-timeout-ms:170000}") int read) {
        return build(url, connect, read);
    }

    /** Short timeouts so the status chip on the page never hangs. */
    @Bean(name = "ollamaProbe")
    public RestClient ollamaProbe(@Value("${translate.ollama.base-url:http://127.0.0.1:11434}") String url) {
        return build(url, 1000, 2000);
    }
}
