package com.org.pdfplatform.cloud;

import com.org.pdfplatform.jobs.JobService;
import org.springframework.beans.factory.InitializingBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** Teaches the existing background-job service (RabbitMQ or in-app queue) the job type TRANSLATE_DOC. */
@Configuration
public class CloudJobsConfig {

    @Bean
    public InitializingBean cloudJobWorkerRegistration(JobService jobs, CloudPipeline pipeline) {
        return () -> jobs.registerProgressWorker(JobService.TYPE_TRANSLATE_DOC, new CloudDocJobWorker(pipeline));
    }
}
