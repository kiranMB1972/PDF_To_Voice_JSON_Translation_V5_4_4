/* V5.0.2 - NEW test for the Camel long-job lane (main application side). */
package com.org.pdfplatform.lane;

import com.org.pdfplatform.jobs.JobMessage;
import com.org.pdfplatform.jobs.JobQueue;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.net.InetSocketAddress;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class LaneJobQueueTest {
    @TempDir Path tmp;
    private HttpServer lane;
    private int laneStatus = 202;
    private final AtomicInteger laneCalls = new AtomicInteger();
    private final List<String> rabbit = new ArrayList<>(), local = new ArrayList<>();

    private final JobQueue rabbitQ = new JobQueue() {
        public String name() { return "rabbitmq"; }
        public void publish(JobMessage m) { rabbit.add(m.jobId()); }
    };
    private final JobQueue localQ = new JobQueue() {
        public String name() { return "local"; }
        public void publish(JobMessage m) { local.add(m.jobId()); }
    };

    @BeforeEach
    void startLane() throws Exception {
        lane = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        lane.createContext("/api/v1/lane/submit", ex -> {
            laneCalls.incrementAndGet();
            ex.getRequestBody().readAllBytes();
            ex.sendResponseHeaders(laneStatus, -1);
            ex.close();
        });
        lane.start();
    }

    @AfterEach
    void stopLane() { lane.stop(0); }

    private LaneClient client() { return new LaneClient("http://127.0.0.1:" + lane.getAddress().getPort() + "/api/v1/lane"); }

    private JobMessage msg(String id, int bytes) throws Exception {
        Path f = tmp.resolve(id + ".upload");
        Files.write(f, new byte[bytes]);
        return new JobMessage(id, "LOAD_PAGES", id + ".pdf", f.toString());
    }

    @Test
    void bigPdfGoesToTheLane_andTheQueueNameSaysSo() throws Exception {
        LaneJobQueue q = new LaneJobQueue(null, localQ, client(), 1000);
        q.publish(msg("big", 5000));
        assertEquals(1, laneCalls.get());
        assertEquals("camel-lane", q.name());
        assertTrue(local.isEmpty());
    }

    @Test
    void aNormalPdfNeverTouchesTheLane_itGoesWhereItAlwaysWent() throws Exception {
        LaneJobQueue withoutRabbit = new LaneJobQueue(null, localQ, client(), 1000);
        withoutRabbit.publish(msg("small1", 500));
        assertEquals(0, laneCalls.get());
        assertEquals(List.of("small1"), local);
        assertEquals("local", withoutRabbit.name());

        LaneJobQueue withRabbit = new LaneJobQueue(rabbitQ, localQ, client(), 1000);
        withRabbit.publish(msg("small2", 500));
        assertEquals(List.of("small2"), rabbit);
        assertEquals("rabbitmq", withRabbit.name());
    }

    @Test
    void aFullLane_429_hands_the_job_to_the_usual_queue_and_is_not_asked_again_for_a_minute() throws Exception {
        laneStatus = 429;
        LaneJobQueue q = new LaneJobQueue(rabbitQ, localQ, client(), 1000);
        q.publish(msg("big1", 5000));
        assertEquals(List.of("big1"), rabbit);
        assertEquals("rabbitmq", q.name());
        q.publish(msg("big2", 5000));
        assertEquals(1, laneCalls.get(), "the lane is left alone while it is marked down");
        assertEquals(List.of("big1", "big2"), rabbit);
    }

    @Test
    void aLaneThatIsNotRunningChangesNothing() throws Exception {
        LaneClient dead = new LaneClient("http://127.0.0.1:1/api/v1/lane");          // nothing listens on port 1
        LaneJobQueue q = new LaneJobQueue(null, localQ, dead, 1000);
        q.publish(msg("big", 5000));
        assertEquals(List.of("big"), local);
        assertFalse(dead.available());
    }
}
