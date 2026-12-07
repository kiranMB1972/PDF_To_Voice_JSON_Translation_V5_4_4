package com.org.pdfplatform.cloud;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.time.Clock;
import java.time.Duration;

/** V4.4: the one shared voice circuit breaker (settings: cloud.voice.* in application.yml). */
@Configuration
public class VoiceBreakerConfig {

    @Bean
    public VoiceCircuitBreaker voiceCircuitBreaker(@Value("${cloud.voice.breaker-cooldown-seconds:300}") long cooldownSeconds,
                                                   @Value("${cloud.voice.breaker-threshold:2}") int threshold) {
        return new VoiceCircuitBreaker(Clock.systemUTC(), Duration.ofSeconds(Math.max(5, cooldownSeconds)), threshold);
    }
}
