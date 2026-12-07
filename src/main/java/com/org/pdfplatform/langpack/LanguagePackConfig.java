package com.org.pdfplatform.langpack;

import com.org.pdfplatform.jobs.JobService;
import com.org.pdfplatform.lang.LanguageGateway;
import org.springframework.beans.factory.InitializingBean;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** Teaches the background-job service (RabbitMQ or the in-app queue) the job type LANGUAGE_PACKS. */
@Configuration
public class LanguagePackConfig {

    @Bean
    public InitializingBean languagePackWorkerRegistration(JobService jobs, LanguageGateway gateway, @Value("${langpack.parallel:4}") int parallel) {
        return () -> jobs.registerProgressWorker(LanguagePackJobWorker.TYPE, new LanguagePackJobWorker(gateway, parallel));
    }
}
