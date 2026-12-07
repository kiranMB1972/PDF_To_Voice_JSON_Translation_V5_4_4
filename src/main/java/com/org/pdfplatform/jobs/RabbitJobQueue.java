package com.org.pdfplatform.jobs;

import org.springframework.amqp.rabbit.connection.Connection;
import org.springframework.amqp.rabbit.connection.ConnectionFactory;
import org.springframework.amqp.rabbit.core.RabbitTemplate;

import java.time.Duration;
import java.time.Instant;

/** RabbitMQ queue: durable messages, so a PDF that was queued is still processed after the app restarts. */
public class RabbitJobQueue implements JobQueue {

    private final RabbitTemplate template;
    private final ConnectionFactory connectionFactory;
    private final String queue;
    private volatile Instant checkedAt = Instant.MIN;
    private volatile boolean reachable;

    public RabbitJobQueue(RabbitTemplate template, ConnectionFactory connectionFactory, String queue) {
        this.template = template;
        this.connectionFactory = connectionFactory;
        this.queue = queue;
    }

    @Override
    public String name() {
        return "rabbitmq";
    }

    /** Publishes to the default exchange with the queue name as routing key. */
    @Override
    public void publish(JobMessage message) {
        template.convertAndSend(queue, message);
    }

    /** Is the broker reachable? Cached for 15 seconds so the page's status call stays fast. */
    public boolean isReachable() {
        Instant now = Instant.now();
        if (Duration.between(checkedAt, now).getSeconds() < 15) {
            return reachable;
        }
        boolean ok;
        try {
            Connection c = connectionFactory.createConnection();
            ok = c.isOpen();
        } catch (Exception e) {
            ok = false;
        }
        reachable = ok;
        checkedAt = now;
        return ok;
    }

    public String getQueue() {
        return queue;
    }
}
