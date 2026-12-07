package com.org.pdfplatform.jobs;

import org.springframework.amqp.core.Binding;
import org.springframework.amqp.core.BindingBuilder;
import org.springframework.amqp.core.DirectExchange;
import org.springframework.amqp.core.Queue;
import org.springframework.amqp.core.QueueBuilder;
import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.amqp.rabbit.connection.ConnectionFactory;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.amqp.support.converter.Jackson2JsonMessageConverter;
import org.springframework.amqp.support.converter.MessageConverter;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Everything RabbitMQ lives here and exists ONLY when jobs.rabbitmq.enabled=true, so with the default setting the application
 * never opens a connection to a broker. Queue "pdf-voice.jobs" is durable; a message that cannot be processed is dead-lettered
 * to "pdf-voice.jobs.dead" (look at it in the management page, http://localhost:15672).
 */
@Configuration
@ConditionalOnProperty(prefix = "jobs.rabbitmq", name = "enabled", havingValue = "true")
public class RabbitJobConfig {

    @Bean
    public Queue jobsQueue(JobsProperties p) {
        return QueueBuilder.durable(p.getRabbitmq().getQueue())
                .withArgument("x-dead-letter-exchange", p.getRabbitmq().getDeadLetterExchange())
                .withArgument("x-dead-letter-routing-key", p.getRabbitmq().getDeadLetterQueue())
                .build();
    }

    @Bean
    public Queue deadLetterQueue(JobsProperties p) {
        return QueueBuilder.durable(p.getRabbitmq().getDeadLetterQueue()).build();
    }

    @Bean
    public DirectExchange deadLetterExchange(JobsProperties p) {
        return new DirectExchange(p.getRabbitmq().getDeadLetterExchange());
    }

    @Bean
    public Binding deadLetterBinding(Queue deadLetterQueue, DirectExchange deadLetterExchange, JobsProperties p) {
        return BindingBuilder.bind(deadLetterQueue).to(deadLetterExchange).with(p.getRabbitmq().getDeadLetterQueue());
    }

    @Bean
    public MessageConverter jobMessageConverter() {
        return new Jackson2JsonMessageConverter();
    }

    @Bean
    public RabbitJobQueue rabbitJobQueue(RabbitTemplate template, ConnectionFactory connectionFactory, JobsProperties p) {
        return new RabbitJobQueue(template, connectionFactory, p.getRabbitmq().getQueue());
    }

    @Bean
    public JobListener jobListener(JobService jobs) {
        return new JobListener(jobs);
    }

    /** Takes jobs from the queue one at a time (prefetch 1) and runs them. */
    public static class JobListener {

        private final JobService jobs;

        public JobListener(JobService jobs) {
            this.jobs = jobs;
        }

        @RabbitListener(queues = "${jobs.rabbitmq.queue:pdf-voice.jobs}")
        public void onJob(JobMessage message) {
            jobs.process(message);
        }
    }
}
