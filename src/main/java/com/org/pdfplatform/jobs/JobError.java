package com.org.pdfplatform.jobs;

/** Why a job failed, in the same code / message / guidance shape as every other error of the app (the page shows it as a visual card). */
public record JobError(String code, String message, String guidance) { }
