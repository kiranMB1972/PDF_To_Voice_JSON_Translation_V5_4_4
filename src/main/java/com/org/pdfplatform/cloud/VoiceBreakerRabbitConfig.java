package com.org.pdfplatform.cloud;

import org.springframework.amqp.core.AnonymousQueue;
import org.springframework.amqp.core.Binding;
import org.springframework.amqp.core.BindingBuilder;
import org.springframework.amqp.core.FanoutExchange;
import org.springframework.amqp.core.Queue;
import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.time.Instant;
import java.util.UUID;

/**
 * V4.4 - when RabbitMQ is on (jobs.rabbitmq.enabled=true), every instance of the app shares the voice decision:
 * a change of the voice circuit breaker (cloud voice -> Edge voice, or back) is published to the fanout exchange
 * "pdf-voice.voice-provider"; every instance has its own auto-delete queue on it and applies the event only if its epoch is newer
 * ({@link VoiceCircuitBreaker#applyRemote}). So with 3 replicas behind Kong, one refusal switches all children at once, and a late or
 * duplicated event can never undo a newer decision. Publishing runs on a virtual thread, so a slow broker never delays a child's request.
 * Without RabbitMQ nothing here exists and the single instance's breaker works alone.
 */
@Configuration
@ConditionalOnProperty(prefix = "jobs.rabbitmq", name = "enabled", havingValue = "true")
public class VoiceBreakerRabbitConfig {

    public static final String EXCHANGE = "pdf-voice.voice-provider";

    /** The message on the wire. origin = the instance that made the change (its own echo is skipped). */
    public record VoiceProviderEvent(String provider, long epoch, String reason, long retryInSeconds, String origin) { }

    @Bean
    public FanoutExchange voiceProviderExchange() {
        return new FanoutExchange(EXCHANGE);
    }

    @Bean
    public Queue voiceProviderQueue() {
        return new AnonymousQueue();                    // one per instance, deleted when the instance stops
    }

    @Bean
    public Binding voiceProviderBinding(Queue voiceProviderQueue, FanoutExchange voiceProviderExchange) {
        return BindingBuilder.bind(voiceProviderQueue).to(voiceProviderExchange);
    }

    @Bean
    public VoiceProviderBroadcaster voiceProviderBroadcaster(RabbitTemplate template, VoiceCircuitBreaker breaker) {
        return new VoiceProviderBroadcaster(template, breaker);
    }

    public static class VoiceProviderBroadcaster {

        private final VoiceCircuitBreaker breaker;
        private final String origin = UUID.randomUUID().toString();

        public VoiceProviderBroadcaster(RabbitTemplate template, VoiceCircuitBreaker breaker) {
            this.breaker = breaker;
            breaker.addListener(s -> Thread.startVirtualThread(() -> {
                try {
                    template.convertAndSend(EXCHANGE, "", new VoiceProviderEvent(s.provider(), s.epoch(), s.reason(), s.retryInSeconds(), origin));
                } catch (RuntimeException e) {
                    // broker down: this instance has switched already; the others decide by themselves on their next refusal
                }
            }));
        }

        @RabbitListener(queues = "#{voiceProviderQueue.name}")
        public void onEvent(VoiceProviderEvent e) {
            if (e == null || origin.equals(e.origin())) {
                return;
            }
            VoiceCircuitBreaker.Mode mode = "EDGE".equals(e.provider()) ? VoiceCircuitBreaker.Mode.OPEN : VoiceCircuitBreaker.Mode.CLOSED;
            breaker.applyRemote(new VoiceCircuitBreaker.Snapshot(e.provider(), mode, e.epoch(), e.reason(), e.retryInSeconds(), Instant.now()));
        }

        public String origin() {
            return origin;
        }
    }
}
