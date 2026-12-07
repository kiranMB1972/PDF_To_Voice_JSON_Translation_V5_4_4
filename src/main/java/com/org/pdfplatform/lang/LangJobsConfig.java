package com.org.pdfplatform.lang;

import com.org.pdfplatform.jobs.JobService;
import org.springframework.beans.factory.InitializingBean;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** Teaches the background-job service (RabbitMQ or the in-app queue) the job type OCR_DOC. */
@Configuration
public class LangJobsConfig {

    @Bean
    public InitializingBean ocrJobWorkerRegistration(JobService jobs, LanguageGateway gateway, PageImages images, @Value("${lang.ocr.parallel:3}") int parallel) {
        return () -> jobs.registerProgressWorker(JobService.TYPE_OCR_DOC, new OcrDocJobWorker(gateway, images, parallel));
    }
}
