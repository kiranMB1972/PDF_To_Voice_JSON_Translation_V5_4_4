package com.org.coastal.core;

/** One failure with a stable code, the HTTP status to answer with and a plain-language hint for the teacher / child. */
public class CoastalException extends RuntimeException {
    public static final String KEY_MISSING = "COASTAL_KEY_MISSING";
    public static final String KEY_INVALID = "COASTAL_KEY_INVALID";
    public static final String RATE_LIMIT = "COASTAL_RATE_LIMIT";
    public static final String ENGINE_ERROR = "COASTAL_ENGINE_ERROR";
    public static final String UNREACHABLE = "COASTAL_UNREACHABLE";
    public static final String UNSUPPORTED = "COASTAL_UNSUPPORTED";
    public static final String BAD_REQUEST = "COASTAL_BAD_REQUEST";
    public static final String NO_ENGINE = "COASTAL_NO_ENGINE";
    public static final String ALL_FAILED = "COASTAL_ALL_ENGINES_FAILED";

    private final String code;
    private final int status;
    private final String guidance;

    public CoastalException(String code, int status, String message, String guidance) {
        super(message);
        this.code = code;
        this.status = status;
        this.guidance = guidance == null ? "" : guidance;
    }

    public CoastalException(String code, int status, String message, String guidance, Throwable cause) {
        super(message, cause);
        this.code = code;
        this.status = status;
        this.guidance = guidance == null ? "" : guidance;
    }

    public String getCode() { return code; }

    public int getStatus() { return status; }

    public String getGuidance() { return guidance; }
}
