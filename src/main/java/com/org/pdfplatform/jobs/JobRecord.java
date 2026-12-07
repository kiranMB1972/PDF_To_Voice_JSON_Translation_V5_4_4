package com.org.pdfplatform.jobs;

import java.time.Instant;

/** One background job as the page sees it. Written by a worker thread, read by the polling request: every field is volatile. */
public final class JobRecord {

    private final String id;
    private final String type;
    private final String fileName;
    private final Instant createdAt;
    private volatile String queue = "";
    private volatile JobStatus status = JobStatus.QUEUED;
    private volatile Object result;
    private volatile JobError error;
    private volatile Instant finishedAt;
    private volatile Object progress;

    public JobRecord(String id, String type, String fileName, Instant createdAt) {
        this.id = id;
        this.type = type;
        this.fileName = fileName;
        this.createdAt = createdAt;
    }

    public String getId() { return id; }
    public String getType() { return type; }
    public String getFileName() { return fileName; }
    public Instant getCreatedAt() { return createdAt; }
    public String getQueue() { return queue; }
    public void setQueue(String queue) { this.queue = queue; }
    public JobStatus getStatus() { return status; }
    public Object getResult() { return result; }
    public JobError getError() { return error; }
    public Instant getFinishedAt() { return finishedAt; }

    /** Partial results of a long job (e.g. the pages translated so far); null for jobs that only report DONE. */
    public Object getProgress() { return progress; }
    public void setProgress(Object progress) { this.progress = progress; }

    public boolean isFinished() { return status == JobStatus.DONE || status == JobStatus.FAILED; }

    public void running() { this.status = JobStatus.RUNNING; }

    public void done(Object result, Instant now) {
        this.result = result;
        this.finishedAt = now;
        this.status = JobStatus.DONE;
    }

    public void failed(JobError error, Instant now) {
        this.error = error;
        this.finishedAt = now;
        this.status = JobStatus.FAILED;
    }
}
