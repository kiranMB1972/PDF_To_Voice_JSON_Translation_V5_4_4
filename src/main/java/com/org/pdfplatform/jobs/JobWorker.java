package com.org.pdfplatform.jobs;

/** The actual work of a job (reading a PDF). Kept separate so the queue code can be tested without a PDF library. */
@FunctionalInterface
public interface JobWorker {

    Object run(String fileName, byte[] data) throws Exception;
}
