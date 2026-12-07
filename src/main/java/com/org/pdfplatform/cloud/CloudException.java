package com.org.pdfplatform.cloud;

/**
 * A cloud engine (Azure Translator, Sarvam) could not be used. Carries its own string code (CLOUD_...), the HTTP status to answer with
 * and plain-words guidance, so the page can show its coloured how-to-fix card instead of raw text.
 */
public class CloudException extends RuntimeException {

    public static final String KEY_MISSING = "CLOUD_KEY_MISSING";
    public static final String KEY_INVALID = "CLOUD_KEY_INVALID";
    public static final String RATE_LIMIT = "CLOUD_RATE_LIMIT";
    public static final String ENGINE_ERROR = "CLOUD_ENGINE_ERROR";
    public static final String UNREACHABLE = "CLOUD_UNREACHABLE";
    public static final String UNSUPPORTED = "CLOUD_UNSUPPORTED";
    public static final String BAD_REQUEST = "CLOUD_BAD_REQUEST";
    /** V4.4: the cloud did not answer in time - treated as a refusal, the Edge voice takes over. */
    public static final String TIMEOUT = "CLOUD_TIMEOUT";
    /** V4.4: the voice circuit breaker is open - answered at once, without calling the cloud. */
    public static final String VOICE_PAUSED = "CLOUD_VOICE_PAUSED";

    private final String code;
    private final int httpStatus;
    private final String guidance;

    public CloudException(String code, int httpStatus, String message, String guidance, Throwable cause) {
        super(message, cause);
        this.code = code;
        this.httpStatus = httpStatus;
        this.guidance = guidance;
    }

    public CloudException(String code, int httpStatus, String message, String guidance) {
        this(code, httpStatus, message, guidance, null);
    }

    public String getCode() { return code; }

    public int getHttpStatus() { return httpStatus; }

    public String getGuidance() { return guidance; }
}
