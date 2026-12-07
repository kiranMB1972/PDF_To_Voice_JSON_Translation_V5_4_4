/* V5.0.2 - NEW separate Camel microservice: the model warm-up scheduler. */
package com.org.cameljson;

import org.apache.camel.builder.RouteBuilder;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.stereotype.Component;

import java.nio.file.Path;
import java.util.Arrays;
import java.util.List;
import java.util.Map;

/** Camel routes: "warm-probe" (a timer reads the PC's load every 5 s) and "warm-report" (the page's answer, queued - the page never waits). */
@Component
public class WarmRoutes extends RouteBuilder {
    public static final String REPORT = "seda:warm-report";
    private final SystemProbe probe;
    private final WarmPlanner planner;

    public WarmRoutes(SystemProbe probe, WarmPlanner planner) { this.probe = probe; this.planner = planner; }

    @Override
    public void configure() {
        from("timer:warm-probe?period=5000&delay=500").routeId("warm-probe").process(e -> probe.refresh());
        from(REPORT + "?concurrentConsumers=1&size=200&blockWhenFull=false").routeId("warm-report")
                .process(e -> { Map<?, ?> b = e.getIn().getBody(Map.class); planner.report(String.valueOf(b.get("lang")), Boolean.TRUE.equals(b.get("ok"))); });
    }

    @Bean
    public static SystemProbe systemProbe(@Value("${darcl.home:}") String home) {
        Path wd = Path.of(System.getProperty("user.dir", "."));
        Path base = home == null || home.isBlank() ? wd : Path.of(home);
        SystemProbe p = new SystemProbe(base.resolve("logs").resolve("darcl.heartbeat"));
        p.refresh();
        return p;
    }

    @Bean
    public static WarmPlanner warmPlanner(@Value("${warmup.order:hi,mr,es,fr,ar,fa}") String order,
                                          @Value("${warmup.max-loaded:3}") int maxLoaded,
                                          @Value("${warmup.gap-seconds:20}") long gapSeconds,
                                          @Value("${warmup.backoff-minutes:10}") long backoffMinutes,
                                          @Value("${warmup.max-cpu:0.6}") double maxCpu,
                                          @Value("${warmup.min-free-mb:1200}") long minFreeMb) {
        List<String> o = Arrays.stream(order.split(",")).map(String::trim).filter(s -> !s.isEmpty()).toList();
        return new WarmPlanner(System::currentTimeMillis, o, maxLoaded, gapSeconds * 1000, backoffMinutes * 60_000, maxCpu, minFreeMb);
    }
}
