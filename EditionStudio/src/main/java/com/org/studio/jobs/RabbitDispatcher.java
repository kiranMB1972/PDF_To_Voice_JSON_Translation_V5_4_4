package com.org.studio.jobs;

import org.springframework.amqp.core.Queue;
import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.stereotype.Component;

/** studio.queue=rabbit: builds travel through RabbitMQ (queue "studio.builds"), so several Studio workers can share the load and survive a restart. */
@Component
@ConditionalOnProperty(name = "studio.queue", havingValue = "rabbit")
public class RabbitDispatcher implements BuildDispatcher {
    public static final String QUEUE = "studio.builds";
    private final RabbitTemplate rabbit;
    private final BuildService service;
    public RabbitDispatcher(RabbitTemplate rabbit, BuildService service) { this.rabbit = rabbit; this.service = service; }

    @Bean public Queue studioBuildsQueue() { return new Queue(QUEUE, true); }
    @Override public void dispatch(long id) { rabbit.convertAndSend(QUEUE, Long.toString(id)); }
    @RabbitListener(queues = QUEUE, concurrency = "1-2") public void onBuild(String id) { service.run(Long.parseLong(id)); }
}
