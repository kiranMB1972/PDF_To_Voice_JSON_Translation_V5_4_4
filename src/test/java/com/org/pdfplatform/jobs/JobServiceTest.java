package com.org.pdfplatform.jobs;

import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class JobServiceTest {

    /** A clock the test can move forward. */
    static final class TestClock extends Clock {
        Instant now = Instant.parse("2026-11-03T10:00:00Z");
        @Override public ZoneId getZone() { return ZoneOffset.UTC; }
        @Override public Clock withZone(ZoneId zone) { return this; }
        @Override public Instant instant() { return now; }
        void advance(Duration d) { now = now.plus(d); }
    }

    /** A queue that records messages and can be told to fail. */
    static final class FakeQueue implements JobQueue {
        final String name;
        final List<JobMessage> sent = new ArrayList<>();
        boolean broken;
        FakeQueue(String name) { this.name = name; }
        @Override public String name() { return name; }
        @Override public void publish(JobMessage m) throws Exception {
            if (broken) {
                throw new IOException("connection refused");
            }
            sent.add(m);
        }
    }

    private final TestClock clock = new TestClock();
    private final FakeQueue rabbit = new FakeQueue("rabbitmq");
    private final FakeQueue local = new FakeQueue("local");
    private final List<String> ran = new ArrayList<>();

    private JobService service(JobQueue primary, JobWorker worker) throws IOException {
        Path dir = Files.createTempDirectory("jobs-test");
        return new JobService(new JobStore(50), primary, local, worker, t -> new JobError("INTERNAL_ERROR", t.getMessage(), "retry"), dir, clock, Duration.ofMinutes(60));
    }

    private JobService okService(JobQueue primary) throws IOException {
        return service(primary, (name, data) -> {
            ran.add(name + ":" + data.length);
            return "RESULT-" + name;
        });
    }

    @Test
    void aJobGoesToRabbitMqWhenItIsOnAndIsRecordedAsQueued() throws Exception {
        JobService s = okService(rabbit);
        JobRecord r = s.submit(JobService.TYPE_ANALYZE_PDF, "book.pdf", new byte[]{1, 2, 3});
        assertEquals("rabbitmq", r.getQueue());
        assertEquals(JobStatus.QUEUED, r.getStatus());
        assertEquals(1, rabbit.sent.size());
        assertEquals(0, local.sent.size());
        JobMessage m = rabbit.sent.get(0);
        assertEquals(r.getId(), m.jobId());
        assertEquals("book.pdf", m.fileName());
        assertTrue(Files.exists(Path.of(m.path())), "the upload waits in a temp file, not in the message");
    }

    @Test
    void withoutRabbitMqTheLocalQueueIsUsed() throws Exception {
        JobService s = okService(null);
        JobRecord r = s.submit(JobService.TYPE_ANALYZE_PDF, "a.pdf", new byte[]{9});
        assertEquals("local", r.getQueue());
        assertEquals(1, local.sent.size());
    }

    @Test
    void anUnreachableBrokerFallsBackToLocalAndRabbitMqIsRetriedAfterThirtySeconds() throws Exception {
        JobService s = okService(rabbit);
        rabbit.broken = true;
        assertEquals("local", s.submit(JobService.TYPE_ANALYZE_PDF, "1.pdf", new byte[]{1}).getQueue());
        rabbit.broken = false;
        clock.advance(Duration.ofSeconds(10));
        assertEquals("local", s.submit(JobService.TYPE_ANALYZE_PDF, "2.pdf", new byte[]{1}).getQueue(), "still resting after the failure");
        assertEquals(0, rabbit.sent.size());
        clock.advance(Duration.ofSeconds(25));
        assertEquals("rabbitmq", s.submit(JobService.TYPE_ANALYZE_PDF, "3.pdf", new byte[]{1}).getQueue(), "broker is tried again");
    }

    @Test
    void processingRunsTheWorkerRecordsTheResultAndDeletesTheTempFile() throws Exception {
        JobService s = okService(rabbit);
        JobRecord r = s.submit(JobService.TYPE_ANALYZE_PDF, "book.pdf", new byte[]{1, 2, 3, 4});
        JobMessage m = rabbit.sent.get(0);
        s.process(m);
        assertEquals(JobStatus.DONE, r.getStatus());
        assertEquals("RESULT-book.pdf", r.getResult());
        assertEquals(List.of("book.pdf:4"), ran);
        assertFalse(Files.exists(Path.of(m.path())));
        assertNotNull(r.getFinishedAt());
    }

    @Test
    void aFailingWorkerBecomesAFailedJobWithTheMappedErrorNotAnException() throws Exception {
        JobService s = service(rabbit, (name, data) -> { throw new IllegalStateException("bad pdf structure"); });
        JobRecord r = s.submit(JobService.TYPE_ANALYZE_PDF, "bad.pdf", new byte[]{1});
        s.process(rabbit.sent.get(0));
        assertEquals(JobStatus.FAILED, r.getStatus());
        assertEquals("bad pdf structure", r.getError().message());
        assertEquals("INTERNAL_ERROR", r.getError().code());
        assertNull(r.getResult());
    }

    @Test
    void aMessageForAnUnknownJobIsDroppedAndItsTempFileRemoved() throws Exception {
        JobService s = okService(rabbit);
        Path orphan = Files.createTempFile("orphan", ".upload");
        s.process(new JobMessage("no-such-job", JobService.TYPE_ANALYZE_PDF, "x.pdf", orphan.toString()));
        assertFalse(Files.exists(orphan));
        assertTrue(ran.isEmpty());
    }

    @Test
    void ifEvenTheLocalQueueRefusesTheJobIsMarkedFailedAtOnce() throws Exception {
        JobService s = okService(null);
        local.broken = true;
        JobRecord r = s.submit(JobService.TYPE_ANALYZE_PDF, "a.pdf", new byte[]{1});
        assertEquals(JobStatus.FAILED, r.getStatus());
        assertEquals("connection refused", r.getError().message());
    }

    @Test
    void finishedJobsAreForgottenAfterTheTimeToLiveButRunningOnesAreKept() throws Exception {
        JobService s = okService(rabbit);
        JobRecord done = s.submit(JobService.TYPE_ANALYZE_PDF, "done.pdf", new byte[]{1});
        JobRecord waiting = s.submit(JobService.TYPE_ANALYZE_PDF, "waiting.pdf", new byte[]{1});
        s.process(rabbit.sent.get(0));
        clock.advance(Duration.ofMinutes(61));
        s.submit(JobService.TYPE_ANALYZE_PDF, "new.pdf", new byte[]{1});                   // submit purges
        assertNull(s.get(done.getId()), "the finished job expired");
        assertNotNull(s.get(waiting.getId()), "a job that has not run yet is never dropped");
    }

    @Test
    void theStoreNeverGrowsPastItsLimitByDroppingTheOldestFinishedJobs() {
        JobStore store = new JobStore(10);
        Instant t = Instant.parse("2026-11-03T10:00:00Z");
        for (int i = 0; i < 15; i++) {
            JobRecord r = store.create("id" + i, "T", "f" + i, t.plusSeconds(i));
            r.done("x", t.plusSeconds(i));
        }
        store.purge(t.plusSeconds(20), Duration.ofDays(1));
        assertEquals(10, store.size());
        assertNull(store.get("id0"));
        assertNotNull(store.get("id14"));
    }
}
