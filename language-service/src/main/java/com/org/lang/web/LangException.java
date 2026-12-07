package com.org.lang.web;

/** A request the Language Service cannot serve; carries the HTTP status, a stable code and plain-words guidance for the page's how-to-fix card. */
public class LangException extends RuntimeException {
    private final String code;
    private final int status;
    private final String guidance;

    public LangException(String code, int status, String message, String guidance) {
        super(message);
        this.code = code;
        this.status = status;
        this.guidance = guidance;
    }

    public String code() { return code; }

    public int status() { return status; }

    public String guidance() { return guidance; }
}
