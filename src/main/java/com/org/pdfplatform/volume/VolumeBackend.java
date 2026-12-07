package com.org.pdfplatform.volume;

/**
 * V5.3.1 - NEW microservice "system volume". What really sets the sound level of this PC (Windows master volume, macOS output volume).
 * One small contract so the service can be tested without a sound card.
 */
public interface VolumeBackend extends AutoCloseable {

    /** False on a server without a sound system (Render, Docker, Linux without a mixer): the page then keeps its own in-browser level. */
    boolean supported();

    /** Master level 0..100. */
    int level() throws Exception;

    boolean muted() throws Exception;

    void setLevel(int percent) throws Exception;

    void setMuted(boolean muted) throws Exception;

    @Override
    default void close() { }
}
