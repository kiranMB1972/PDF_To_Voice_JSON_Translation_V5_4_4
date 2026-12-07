package com.org.pdfplatform.cloud;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.Consumer;

/**
 * V4.4 - one circuit breaker for the cloud voice (Sarvam Bulbul v3), shared by every child using this server.
 *
 * <pre>
 *  CLOSED    the cloud voice is used.
 *  OPEN      the cloud refused (no key, wrong key, quota / rate limit, timeout) or failed {@code threshold} times in a row:
 *            POST /api/v1/cloud/tts answers CLOUD_VOICE_PAUSED in microseconds WITHOUT calling the cloud, and every page switches
 *            to the free Microsoft Edge voice at once.
 *  HALF_OPEN the cool-down ended: exactly ONE request (the probe) may try the cloud. Success -> CLOSED, failure -> OPEN again.
 * </pre>
 *
 * Race-free by construction (no locks, so it is also safe on virtual threads): the whole state is ONE immutable record swapped with
 * compare-and-set; every change of provider increases {@code epoch}. Changes made by another server instance arrive as events
 * (RabbitMQ fanout, see {@link VoiceBreakerRabbitConfig}) and are applied only when their epoch is newer, so a late or duplicated
 * event can never undo a newer decision. Listeners are told after the swap, outside any retry loop, exactly once per change.
 */
public class VoiceCircuitBreaker {

    public enum Mode { CLOSED, OPEN, HALF_OPEN }

    /** Codes that mean "the provider refuses": open at once. */
    static final Set<String> DENIAL = Set.of(CloudException.KEY_MISSING, CloudException.KEY_INVALID, CloudException.RATE_LIMIT,
            CloudException.TIMEOUT);
    /** Codes that are the request's fault, not the provider's: never counted. */
    static final Set<String> IGNORED = Set.of(CloudException.UNSUPPORTED, CloudException.BAD_REQUEST, CloudException.VOICE_PAUSED);

    /** What the page and the other instances see. provider = CLOUD or EDGE. */
    public record Snapshot(String provider, Mode mode, long epoch, String reason, long retryInSeconds, Instant changedAt) {
        public Map<String, Object> toMap() {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("provider", provider);
            m.put("mode", mode.name());
            m.put("epoch", epoch);
            m.put("reason", reason);
            m.put("retryInSeconds", retryInSeconds);
            m.put("changedAt", changedAt.toString());
            return m;
        }
    }

    private record State(Mode mode, long epoch, int failures, Instant openedAt, String reason, Instant probeAt, Instant changedAt) { }

    private final Clock clock;
    private final Duration cooldown;
    private final Duration probeTimeout;
    private final int threshold;
    private final AtomicReference<State> state;
    private final List<Consumer<Snapshot>> listeners = new CopyOnWriteArrayList<>();

    public VoiceCircuitBreaker() {
        this(Clock.systemUTC(), Duration.ofMinutes(5), 2);
    }

    public VoiceCircuitBreaker(Clock clock, Duration cooldown, int threshold) {
        this.clock = clock;
        this.cooldown = cooldown;
        this.probeTimeout = Duration.ofSeconds(30);
        this.threshold = Math.max(1, threshold);
        Instant now = clock.instant();
        this.state = new AtomicReference<>(new State(Mode.CLOSED, 0, 0, Instant.EPOCH, "", Instant.EPOCH, now));
    }

    /** May this request call the cloud? Never blocks. In HALF_OPEN only one caller wins the probe. */
    public boolean tryAcquire() {
        while (true) {
            State s = state.get();
            Instant now = clock.instant();
            switch (s.mode()) {
                case CLOSED -> { return true; }
                case OPEN -> {
                    if (now.isBefore(s.openedAt().plus(cooldown))) {
                        return false;
                    }
                    State probe = new State(Mode.HALF_OPEN, s.epoch(), s.failures(), s.openedAt(), s.reason(), now, s.changedAt());
                    if (state.compareAndSet(s, probe)) {
                        return true;
                    }
                }
                case HALF_OPEN -> {
                    if (now.isBefore(s.probeAt().plus(probeTimeout))) {
                        return false;                                   // one probe is already running
                    }
                    State probe = new State(Mode.HALF_OPEN, s.epoch(), s.failures(), s.openedAt(), s.reason(), now, s.changedAt());
                    if (state.compareAndSet(s, probe)) {
                        return true;                                    // the old probe never reported back: take over
                    }
                }
            }
        }
    }

    public void onSuccess() {
        State before;
        State after;
        do {
            before = state.get();
            if (before.mode() == Mode.CLOSED && before.failures() == 0) {
                return;
            }
            after = before.mode() == Mode.CLOSED
                    ? new State(Mode.CLOSED, before.epoch(), 0, before.openedAt(), "", before.probeAt(), before.changedAt())
                    : new State(Mode.CLOSED, before.epoch() + 1, 0, Instant.EPOCH, "", Instant.EPOCH, clock.instant());
        } while (!state.compareAndSet(before, after));
        notifyIfChanged(before, after);
    }

    /** @param code a CloudException code (or CLOUD_TIMEOUT / CLOUD_UNREACHABLE / CLOUD_ENGINE_ERROR). */
    public void onFailure(String code) {
        String c = code == null ? CloudException.ENGINE_ERROR : code;
        if (IGNORED.contains(c)) {
            releaseProbe();                                             // the probe asked for something the cloud cannot do: let another try
            return;
        }
        State before;
        State after;
        do {
            before = state.get();
            Instant now = clock.instant();
            boolean open = before.mode() == Mode.HALF_OPEN || DENIAL.contains(c) || before.failures() + 1 >= threshold;
            if (before.mode() == Mode.OPEN) {
                return;                                                 // already open (a late answer of an older request)
            }
            after = open
                    ? new State(Mode.OPEN, before.epoch() + 1, 0, now, c, Instant.EPOCH, now)
                    : new State(Mode.CLOSED, before.epoch(), before.failures() + 1, before.openedAt(), before.reason(), before.probeAt(), before.changedAt());
        } while (!state.compareAndSet(before, after));
        notifyIfChanged(before, after);
    }

    /**
     * A decision made by another instance. Applied only when its epoch is NEWER; returns true when applied.
     * Listeners are NOT told (the event came from the broadcast, so re-broadcasting it would only echo).
     */
    public boolean applyRemote(Snapshot remote) {
        if (remote == null) {
            return false;
        }
        State before;
        State after;
        do {
            before = state.get();
            if (remote.epoch() <= before.epoch()) {
                return false;
            }
            Instant now = clock.instant();
            after = "EDGE".equals(remote.provider())
                    ? new State(Mode.OPEN, remote.epoch(), 0, now.minus(cooldown).plusSeconds(Math.max(1, remote.retryInSeconds())), remote.reason(), Instant.EPOCH, now)
                    : new State(Mode.CLOSED, remote.epoch(), 0, Instant.EPOCH, "", Instant.EPOCH, now);
        } while (!state.compareAndSet(before, after));
        return true;
    }

    private void releaseProbe() {
        State s = state.get();
        if (s.mode() == Mode.HALF_OPEN) {
            state.compareAndSet(s, new State(Mode.HALF_OPEN, s.epoch(), s.failures(), s.openedAt(), s.reason(), Instant.EPOCH, s.changedAt()));
        }
    }

    public Snapshot snapshot() {
        State s = state.get();
        long retry = 0;
        if (s.mode() == Mode.OPEN) {
            retry = Math.max(0, Duration.between(clock.instant(), s.openedAt().plus(cooldown)).toSeconds());
        }
        return new Snapshot(s.mode() == Mode.CLOSED ? "CLOUD" : "EDGE", s.mode(), s.epoch(), s.reason(), retry, s.changedAt());
    }

    /** Called once per change of provider (CLOUD <-> EDGE), on the thread that made the change. */
    public void addListener(Consumer<Snapshot> listener) {
        listeners.add(listener);
    }

    private void notifyIfChanged(State before, State after) {
        if (before.epoch() == after.epoch()) {
            return;
        }
        Snapshot snap = snapshot();
        for (Consumer<Snapshot> l : listeners) {
            try {
                l.accept(snap);
            } catch (RuntimeException e) {
                // a listener (e.g. the RabbitMQ broadcast while the broker is down) must never break the switch itself
            }
        }
    }
}
