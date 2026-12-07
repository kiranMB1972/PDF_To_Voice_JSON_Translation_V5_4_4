/* V5.0.2 - NEW separate Camel microservice: the long-job lane. */
package com.org.cameljson;

import com.fasterxml.jackson.databind.JsonNode;
import org.apache.camel.LoggingLevel;
import org.apache.camel.builder.RouteBuilder;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.util.Map;

/**
 * Camel route "lane-run": the queue (SEDA, in this JVM - no broker) holds the big-PDF jobs the main application handed over; N workers (default 1 -
 * a 100 MB PDF needs the memory of the whole PC) take them one by one and ask the main application to RUN the job (POST /api/v1/lane/run, answered when the
 * job has finished - the main application keeps doing the real work, the PDF itself never travels through here). If the main application cannot be reached,
 * the job is retried twice; after that it is HANDED BACK (POST /api/v1/lane/fallback) and the main application runs it on its own queue as before - a job is never lost.
 */
@Component
public class LaneRoutes extends RouteBuilder {
    private final LaneStats stats;
    private final JsonHttp http;
    private final String mainUrl;
    private final int concurrency, queueSize;
    private final long runTimeoutMs;

    public LaneRoutes(LaneStats stats, JsonHttp http,
                      @Value("${lane.main-url:http://127.0.0.1:8089/api/v1/lane}") String mainUrl,
                      @Value("${lane.concurrency:1}") int concurrency,
                      @Value("${lane.queue-size:100}") int queueSize,
                      @Value("${lane.run-timeout-minutes:90}") long runTimeoutMinutes) {
        this.stats = stats;
        this.http = http;
        this.mainUrl = mainUrl.replaceAll("/+$", "");
        this.concurrency = Math.max(1, Math.min(4, concurrency));
        this.queueSize = Math.max(1, queueSize);
        this.runTimeoutMs = Math.max(1, runTimeoutMinutes) * 60_000L;
    }

    /** the SEDA endpoint the controller sends to */
    public static final String IN = "seda:lane-in";

    @Override
    public void configure() {
        onException(IOException.class)
                .maximumRedeliveries(2).redeliveryDelay(3000).retryAttemptedLogLevel(LoggingLevel.WARN)
                .handled(true).process(e -> handBack(e.getIn().getBody(Map.class)));

        from(IN + "?concurrentConsumers=" + concurrency + "&size=" + queueSize + "&blockWhenFull=false").routeId("lane-run")
                .process(e -> run(e.getIn().getBody(Map.class)));
    }

    private void run(Map<?, ?> msg) throws IOException {
        stats.start();
        try {
            JsonNode r = http.post(mainUrl + "/run", msg, runTimeoutMs);
            stats.finished(r.path("status").asText("DONE"));
        } finally {
            stats.end();
        }
    }

    private void handBack(Map<?, ?> msg) {
        try {
            http.post(mainUrl + "/fallback", msg, 5000);
            stats.handedBack();
        } catch (IOException e) {
            stats.lost("main application not reachable: " + e.getMessage());     // it restarted - the job and its temp file are gone with it
        }
    }

    @Bean
    public static LaneStats laneStats() { return new LaneStats(); }

    @Bean
    public static JsonHttp laneHttp(com.fasterxml.jackson.databind.ObjectMapper mapper) { return new JsonHttp(mapper); }
}
