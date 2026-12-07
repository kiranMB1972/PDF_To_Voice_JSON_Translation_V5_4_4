package com.org.pdfplatform.jobs;

import com.org.pdfplatform.exception.ErrorMapper;
import com.org.pdfplatform.service.DocumentIntelligenceService;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.nio.file.Path;
import java.time.Clock;
import java.time.Duration;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@Configuration
@EnableConfigurationProperties(JobsProperties.class)
public class JobsConfig {

    @Bean
    public JobStore jobStore(JobsProperties p) {
        return new JobStore(p.getMaxJobsKept());
    }

    @Bean(destroyMethod = "shutdown")
    public ExecutorService jobExecutor(JobsProperties p) {
        return Executors.newFixedThreadPool(Math.max(1, p.getLocalConcurrency()), r -> {
            Thread t = new Thread(r, "pdf-job");
            t.setDaemon(true);
            return t;
        });
    }

    @Bean
    public LocalJobQueue localJobQueue(@Qualifier("jobExecutor") ExecutorService jobExecutor, ObjectProvider<JobService> jobs) {
        return new LocalJobQueue(jobExecutor, jobs);
    }

    @Bean
    /* Changes only for the new Camel long-job lane microservice (V5.0.2): + Environment env, and the queue is wrapped by LaneWiring.wrap(...) - with camel-lane.enabled=false, or the lane
       not running, or a document under camel-lane.min-mb, the jobs go exactly where they went before (RabbitMQ, else the in-process queue). Old lines kept below as comments. */
    // public JobService jobService(JobStore store, ObjectProvider<RabbitJobQueue> rabbit, LocalJobQueue local, DocumentIntelligenceService docs, JobsProperties p) {
    public JobService jobService(JobStore store, ObjectProvider<RabbitJobQueue> rabbit, LocalJobQueue local, DocumentIntelligenceService docs, JobsProperties p,
                                 org.springframework.core.env.Environment env) {
        JobWorker worker = (name, data) -> docs.analyze(data, name);
        // return new JobService(store, rabbit.getIfAvailable(), local, worker, t -> {
        return new JobService(store, com.org.pdfplatform.lane.LaneWiring.wrap(rabbit.getIfAvailable(), local, env), local, worker, t -> {
            if (t instanceof com.org.pdfplatform.cloud.CloudException ce) {
                return new JobError(ce.getCode(), ce.getMessage(), ce.getGuidance());
            }
            if (t instanceof com.org.pdfplatform.lang.LangServiceException le) {
                return new JobError(le.getCode(), le.getMessage(), le.getGuidance());
            }
            ErrorMapper.Mapped m = ErrorMapper.map(t, "/api/v1/jobs");
            return new JobError(m.code().name(), m.message(), m.guidance());
        }, Path.of(System.getProperty("java.io.tmpdir"), "pdf-voice-jobs"), Clock.systemUTC(), Duration.ofMinutes(p.getResultTtlMinutes()));
    }
}
