package com.org.pdfplatform.jobs;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import java.util.function.Function;

/**
 * Background jobs. submit() stores the upload in a temp file, registers the job and hands a small message to the PRIMARY queue
 * (RabbitMQ when it is switched on and reachable); if the broker cannot be reached it falls back to the in-process queue, so the
 * person never sees "RabbitMQ is down" - and tries RabbitMQ again after 30 seconds. process() is called by whichever queue
 * delivers the message (the RabbitMQ listener or the local executor): it runs the worker and records DONE or FAILED.
 */
public final class JobService {

    public static final String TYPE_ANALYZE_PDF = "ANALYZE_PDF";
    public static final String TYPE_TRANSLATE_DOC = "TRANSLATE_DOC";
    public static final String TYPE_OCR_DOC = "OCR_DOC";
    public static final String TYPE_LOAD_PAGES = "LOAD_PAGES";            // V4.4.4.4.1: first pages at once, then the whole document (PageLoadJobWorker)
    private static final Duration RETRY_PRIMARY_AFTER = Duration.ofSeconds(30);

    private final JobStore store;
    private final JobQueue primary;                       // may be null (RabbitMQ off)
    private final JobQueue fallback;
    private final JobWorker worker;
    private final Function<Throwable, JobError> errors;
    private final Path tempDir;
    private final Clock clock;
    private final Duration ttl;
    private volatile Instant primaryDownUntil = Instant.MIN;
    private final java.util.Map<String, JobProgressWorker> progressWorkers = new java.util.concurrent.ConcurrentHashMap<>();

    public JobService(JobStore store, JobQueue primary, JobQueue fallback, JobWorker worker, Function<Throwable, JobError> errors,
                      Path tempDir, Clock clock, Duration ttl) {
        this.store = store;
        this.primary = primary;
        this.fallback = fallback;
        this.worker = worker;
        this.errors = errors;
        this.tempDir = tempDir;
        this.clock = clock;
        this.ttl = ttl;
    }

    /** Adds a job type that reports progress (the default worker keeps reading PDFs). */
    public void registerProgressWorker(String type, JobProgressWorker w) {
        progressWorkers.put(type, w);
    }

    public JobRecord submit(String type, String fileName, byte[] data) throws IOException {
        Instant now = clock.instant();
        store.purge(now, ttl);
        String id = UUID.randomUUID().toString();
        Files.createDirectories(tempDir);
        Path file = tempDir.resolve(id + ".upload");
        Files.write(file, data);
        JobRecord rec = store.create(id, type, fileName, now);
        JobMessage msg = new JobMessage(id, type, fileName, file.toString());
        if (primary != null && now.isAfter(primaryDownUntil)) {
            try {
                primary.publish(msg);
                rec.setQueue(primary.name());
                return rec;
            } catch (Exception e) {
                primaryDownUntil = now.plus(RETRY_PRIMARY_AFTER);          // broker unreachable: use the local queue for a while
            }
        }
        try {
            rec.setQueue(fallback.name());
            fallback.publish(msg);
        } catch (Exception e) {
            rec.failed(errors.apply(e), clock.instant());
            deleteQuietly(file);
        }
        return rec;
    }

    /** Runs one job. Never throws: a failure is recorded on the job so the page can show it. */
    public void process(JobMessage msg) {
        JobRecord rec = store.get(msg.jobId());
        Path file = Path.of(msg.path());
        if (rec == null) {                                                  // a message from before a restart: nobody can ask for its result
            deleteQuietly(file);
            return;
        }
        rec.running();
        try {
            byte[] data = Files.readAllBytes(file);
            JobProgressWorker pw = progressWorkers.get(msg.type());
            Object result = pw != null ? pw.run(msg.fileName(), data, rec::setProgress) : worker.run(msg.fileName(), data);
            rec.done(result, clock.instant());
        } catch (Throwable t) {
            rec.failed(errors.apply(t), clock.instant());
        } finally {
            deleteQuietly(file);
        }
    }

    public JobRecord get(String id) {
        return store.get(id);
    }

    public int jobsKept() {
        return store.size();
    }

    public boolean usesPrimary() {
        return primary != null;
    }

    private static void deleteQuietly(Path p) {
        try {
            Files.deleteIfExists(p);
        } catch (IOException ignored) {
            // a leftover temp file is harmless
        }
    }
}
