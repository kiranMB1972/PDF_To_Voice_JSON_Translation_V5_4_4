package com.org.pdfplatform.jobs;

/** What travels through the queue: only ids and a path - never the PDF itself (a 200 MB file does not belong in a message). */
public record JobMessage(String jobId, String type, String fileName, String path) { }
