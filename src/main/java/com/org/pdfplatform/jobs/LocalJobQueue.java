package com.org.pdfplatform.jobs;

import org.springframework.beans.factory.ObjectProvider;

import java.util.concurrent.ExecutorService;

/** In-process queue: used when RabbitMQ is off or unreachable. A small thread pool keeps big PDFs from exhausting memory. */
public class LocalJobQueue implements JobQueue {

    private final ExecutorService executor;
    private final ObjectProvider<JobService> jobs;          // lazy: JobService itself holds this queue

    public LocalJobQueue(ExecutorService executor, ObjectProvider<JobService> jobs) {
        this.executor = executor;
        this.jobs = jobs;
    }

    @Override
    public String name() {
        return "local";
    }

    @Override
    public void publish(JobMessage message) {
        executor.execute(() -> jobs.getObject().process(message));
    }
}
