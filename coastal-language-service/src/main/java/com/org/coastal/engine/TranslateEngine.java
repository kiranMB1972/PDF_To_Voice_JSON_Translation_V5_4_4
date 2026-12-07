package com.org.coastal.engine;

/** One translation provider. Language codes are the application's own: tcy sa kok ar fa en kn ta te ml ur hi mr es fr. */
public interface TranslateEngine {

    String id();

    String label();

    /** A key / address is present. */
    boolean configured();

    /** What to set when it is not configured (shown to the teacher). */
    String howToEnable();

    boolean supports(String from, String to);

    /** Longest piece one call may carry. */
    int maxChars();

    /** One piece (never longer than maxChars). from may be "auto" or blank. */
    String translate(String text, String from, String to);

    /** Results are a best effort and must be checked by a teacher. */
    default boolean experimental() { return false; }
}
