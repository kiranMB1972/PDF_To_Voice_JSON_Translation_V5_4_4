package com.org.pdfplatform.jobs;

import org.springframework.boot.context.properties.ConfigurationProperties;

/** jobs.* in application.yml */
@ConfigurationProperties(prefix = "jobs")
public class JobsProperties {

    /** PDFs of at least this size are analysed as a background job (the page polls for the result). */
    private int asyncThresholdMb = 8;
    private int resultTtlMinutes = 120;
    private int localConcurrency = 2;
    private int maxJobsKept = 200;
    private final Rabbitmq rabbitmq = new Rabbitmq();

    public int getAsyncThresholdMb() { return asyncThresholdMb; }
    public void setAsyncThresholdMb(int v) { this.asyncThresholdMb = v; }
    public int getResultTtlMinutes() { return resultTtlMinutes; }
    public void setResultTtlMinutes(int v) { this.resultTtlMinutes = v; }
    public int getLocalConcurrency() { return localConcurrency; }
    public void setLocalConcurrency(int v) { this.localConcurrency = v; }
    public int getMaxJobsKept() { return maxJobsKept; }
    public void setMaxJobsKept(int v) { this.maxJobsKept = v; }
    public Rabbitmq getRabbitmq() { return rabbitmq; }

    public static class Rabbitmq {
        private boolean enabled;
        private String queue = "pdf-voice.jobs";
        private String deadLetterQueue = "pdf-voice.jobs.dead";
        private String deadLetterExchange = "pdf-voice.jobs.dlx";

        public boolean isEnabled() { return enabled; }
        public void setEnabled(boolean v) { this.enabled = v; }
        public String getQueue() { return queue; }
        public void setQueue(String v) { this.queue = v; }
        public String getDeadLetterQueue() { return deadLetterQueue; }
        public void setDeadLetterQueue(String v) { this.deadLetterQueue = v; }
        public String getDeadLetterExchange() { return deadLetterExchange; }
        public void setDeadLetterExchange(String v) { this.deadLetterExchange = v; }
    }
}
