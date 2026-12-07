package com.org.pdfplatform.jobs;

import com.org.pdfplatform.service.DocumentIntelligenceService;
import org.springframework.beans.factory.InitializingBean;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** V4.4.4.4.1: teaches the background-job service (RabbitMQ or the in-app queue) the job type LOAD_PAGES. */
@Configuration
public class PageLoadJobsConfig {

    @Bean
    public InitializingBean pageLoadJobWorkerRegistration(JobService jobs, DocumentIntelligenceService docs,
                                                          @Value("${pdf-voice.first-pages:2}") int firstPages) {
        return () -> jobs.registerProgressWorker(JobService.TYPE_LOAD_PAGES, new PageLoadJobWorker(docs, firstPages));
    }
}
