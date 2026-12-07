package com.org.pdfplatform.cloud;

import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.List;
import java.util.concurrent.CompletionException;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeoutException;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** V4.4 - the shared voice circuit breaker: refusals switch at once, one probe, epochs, and no race under 10,000 virtual threads. */
class VoiceCircuitBreakerTest {

    static final class MutableClock extends Clock {
        Instant t = Instant.parse("2026-01-01T00:00:00Z");
        @Override public ZoneId getZone() { return ZoneOffset.UTC; }
        @Override public Clock withZone(ZoneId zone) { return this; }
        @Override public Instant instant() { return t; }
    }

    private static VoiceCircuitBreaker.Snapshot remote(String provider, long epoch, long retry) {
        return new VoiceCircuitBreaker.Snapshot(provider, "EDGE".equals(provider) ? VoiceCircuitBreaker.Mode.OPEN : VoiceCircuitBreaker.Mode.CLOSED,
                epoch, "CLOUD_RATE_LIMIT", retry, Instant.now());
    }

    @Test
    void ordinaryFailuresOpenAtTheThresholdAndASuccessResetsTheCount() {
        VoiceCircuitBreaker b = new VoiceCircuitBreaker(new MutableClock(), Duration.ofSeconds(60), 2);
        b.onFailure(CloudException.ENGINE_ERROR);
        assertEquals("CLOUD", b.snapshot().provider());
        b.onSuccess();
        b.onFailure(CloudException.ENGINE_ERROR);
        assertEquals("CLOUD", b.snapshot().provider());
        b.onFailure(CloudException.UNREACHABLE);
        assertEquals("EDGE", b.snapshot().provider());
        assertEquals(1, b.snapshot().epoch());
        assertFalse(b.tryAcquire());
        assertEquals(60, b.snapshot().retryInSeconds());
    }

    @Test
    void refusalsOpenAtOnceAndRequestProblemsAreIgnored() {
        for (String code : List.of(CloudException.KEY_MISSING, CloudException.KEY_INVALID, CloudException.RATE_LIMIT, CloudException.TIMEOUT)) {
            VoiceCircuitBreaker b = new VoiceCircuitBreaker(new MutableClock(), Duration.ofSeconds(60), 5);
            b.onFailure(code);
            assertEquals("EDGE", b.snapshot().provider(), code);
        }
        VoiceCircuitBreaker b = new VoiceCircuitBreaker(new MutableClock(), Duration.ofSeconds(60), 1);
        b.onFailure(CloudException.UNSUPPORTED);
        b.onFailure(CloudException.BAD_REQUEST);
        b.onFailure(CloudException.VOICE_PAUSED);
        assertEquals("CLOUD", b.snapshot().provider());
    }

    @Test
    void afterTheCooldownOneProbeDecides() {
        MutableClock c = new MutableClock();
        VoiceCircuitBreaker b = new VoiceCircuitBreaker(c, Duration.ofSeconds(60), 2);
        List<String> events = new CopyOnWriteArrayList<>();
        b.addListener(s -> events.add(s.provider() + s.epoch()));
        b.onFailure(CloudException.RATE_LIMIT);
        c.t = c.t.plusSeconds(60);
        assertTrue(b.tryAcquire());
        assertFalse(b.tryAcquire(), "only one probe at a time");
        b.onFailure(CloudException.TIMEOUT);
        assertEquals(VoiceCircuitBreaker.Mode.OPEN, b.snapshot().mode());
        c.t = c.t.plusSeconds(60);
        assertTrue(b.tryAcquire());
        b.onSuccess();
        assertEquals("CLOUD", b.snapshot().provider());
        assertEquals(List.of("EDGE1", "EDGE2", "CLOUD3"), events);
    }

    @Test
    void remoteDecisionsApplyOnlyWhenNewer() {
        VoiceCircuitBreaker b = new VoiceCircuitBreaker(new MutableClock(), Duration.ofSeconds(60), 2);
        b.onFailure(CloudException.KEY_MISSING);                                   // epoch 1
        assertFalse(b.applyRemote(remote("CLOUD", 1, 0)), "same epoch ignored");
        assertTrue(b.applyRemote(remote("CLOUD", 7, 0)));
        assertEquals("CLOUD", b.snapshot().provider());
        assertFalse(b.applyRemote(remote("EDGE", 6, 30)), "stale event ignored");
        assertTrue(b.applyRemote(remote("EDGE", 8, 30)));
        assertFalse(b.tryAcquire());
        assertEquals(30, b.snapshot().retryInSeconds());
    }

    @Test
    void aBrokenListenerNeverBreaksTheSwitch() {
        VoiceCircuitBreaker b = new VoiceCircuitBreaker(new MutableClock(), Duration.ofSeconds(60), 1);
        b.addListener(s -> { throw new IllegalStateException("broker down"); });
        b.onFailure(CloudException.RATE_LIMIT);
        assertEquals("EDGE", b.snapshot().provider());
    }

    @Test
    void noRaceUnderTenThousandVirtualThreads() {
        MutableClock c = new MutableClock();
        VoiceCircuitBreaker b = new VoiceCircuitBreaker(c, Duration.ofSeconds(1), 1);
        AtomicInteger changes = new AtomicInteger();
        b.addListener(s -> changes.incrementAndGet());
        try (var ex = Executors.newVirtualThreadPerTaskExecutor()) {
            for (int i = 0; i < 10_000; i++) ex.submit(() -> b.onFailure(CloudException.RATE_LIMIT));
        }
        assertEquals(1, changes.get(), "10,000 refusals at once -> exactly one switch");
        c.t = c.t.plusSeconds(1);
        AtomicInteger probes = new AtomicInteger();
        try (var ex = Executors.newVirtualThreadPerTaskExecutor()) {
            for (int i = 0; i < 10_000; i++) ex.submit(() -> { if (b.tryAcquire()) probes.incrementAndGet(); });
        }
        assertEquals(1, probes.get(), "exactly one probe");
        try (var ex = Executors.newVirtualThreadPerTaskExecutor()) {
            for (int i = 0; i < 10_000; i++) ex.submit(b::onSuccess);
        }
        assertEquals(2, changes.get(), "exactly one switch back");
    }

    @Test
    void timeoutsAreClassifiedAsRefusals() {
        assertEquals(CloudException.TIMEOUT, CloudApiController.codeOf(new CompletionException(new TimeoutException())));
        assertEquals(CloudException.RATE_LIMIT, CloudApiController.codeOf(new CloudException(CloudException.RATE_LIMIT, 429, "busy", "wait")));
        assertEquals(CloudException.ENGINE_ERROR, CloudApiController.codeOf(new IllegalStateException("x")));
    }
}
