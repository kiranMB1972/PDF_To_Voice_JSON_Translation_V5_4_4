package com.org.pdfplatform.jobs;

/** Where a job message goes: RabbitMQ (durable, survives a restart of the app) or the in-process queue (fallback). */
public interface JobQueue {

    /** Short name shown on the page: "rabbitmq" or "local". */
    String name();

    /** @throws Exception when the message could not be handed over (broker down ...) - the caller then uses the fallback */
    void publish(JobMessage message) throws Exception;
}
