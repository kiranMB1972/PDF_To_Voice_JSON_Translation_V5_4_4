package com.org.pdfplatform.exception;

/** The translation engine (Ollama) is not reachable or has no such model. The app never fakes a translation. */
public class TranslationUnavailableException extends RuntimeException {

    private final String guidance;
    private final boolean timeout;

    public TranslationUnavailableException(String message, String guidance, Throwable cause) {
        this(message, guidance, cause, false);
    }

    /** timeout = true: the engine IS there but did not finish in time (reported as TRANSLATION_TIMEOUT, not "offline"). */
    public TranslationUnavailableException(String message, String guidance, Throwable cause, boolean timeout) {
        super(message, cause);
        this.guidance = guidance;
        this.timeout = timeout;
    }

    public boolean isTimeout() { return timeout; }

    public String getGuidance() { return guidance; }
}
