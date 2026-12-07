package com.org.pdfplatform.lang;

/** The Language Service (dictionary, OCR, AI proofreading) could not do what was asked; carries the HTTP status, a stable code and plain-words guidance. */
public class LangServiceException extends RuntimeException {
    private final String code;
    private final int status;
    private final String guidance;

    public LangServiceException(String code, int status, String message, String guidance, Throwable cause) {
        super(message, cause);
        this.code = code;
        this.status = status;
        this.guidance = guidance;
    }

    public String getCode() { return code; }

    public int getStatus() { return status; }

    public String getGuidance() { return guidance; }
}
