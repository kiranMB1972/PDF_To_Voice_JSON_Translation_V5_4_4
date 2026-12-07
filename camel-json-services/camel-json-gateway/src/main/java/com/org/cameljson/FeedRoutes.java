/* Changes only for 'Translate JSON & speak', 'Translate all pages in background' buttons microservices */
package com.org.cameljson;

import com.fasterxml.jackson.databind.JsonNode;
import org.apache.camel.CamelContext;
import org.apache.camel.ProducerTemplate;
import org.apache.camel.builder.RouteBuilder;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * Camel routes of the gateway (all SEDA queues, inside this one service - no broker or extra port):
 *   seda:feed-job   1. every page of the job is looked up in camel-json-cache AT ONCE (one call) -> found pages are ready in milliseconds
 *                   2. the other pages: to seda:feed-page when the translator has a language-hub engine, otherwise marked EDGE at once
 *                      (the browser's free Edge translator does them - the page order is kept: the page on screen first)
 *   seda:feed-page  N workers: one page each through camel-json-translator; a good answer is also stored in the cache
 *   seda:feed-store answers of the hub and of the browser go to the cache without anybody waiting
 */
@Component
public class FeedRoutes extends RouteBuilder {
    private final Services services;
    private final int workers;

    public FeedRoutes(Services services, @Value("${feed.workers:3}") int workers) { this.services = services; this.workers = Math.max(1, Math.min(8, workers)); }

    private volatile ProducerTemplate tpl;

    /** one template for the whole service, made on first use (injecting it would make Spring wait for Camel while Camel waits for these routes) */
    private ProducerTemplate tpl(CamelContext ctx) {
        ProducerTemplate t = tpl;
        if (t == null) synchronized (this) { if ((t = tpl) == null) tpl = t = ctx.createProducerTemplate(); }
        return t;
    }

    @Override
    @SuppressWarnings("unchecked")
    public void configure() {
        from("seda:feed-job?concurrentConsumers=2").routeId("feed-job")
                .process(e -> {
                    FeedJob job = e.getIn().getBody(FeedJob.class);
                    Map<String, String> hits = services.lookup(Services.keys(job));
                    List<FeedJob.Item> misses = new ArrayList<>();
                    for (FeedJob.Item it : job.items()) {
                        String t = hits.get(it.key());
                        if (t != null) job.settle(it, "CACHED", t, "cache"); else misses.add(it);
                    }
                    boolean hub = !misses.isEmpty() && !job.cancelled() && services.translatorUsable();
                    for (FeedJob.Item it : misses) {
                        if (hub) tpl(e.getContext()).sendBody("seda:feed-page", new Object[] { job, it });
                        else job.settle(it, "EDGE", "", "edge-browser");
                    }
                });

        from("seda:feed-page?concurrentConsumers=" + workers).routeId("feed-page")
                .process(e -> {
                    Object[] p = e.getIn().getBody(Object[].class);
                    FeedJob job = (FeedJob) p[0]; FeedJob.Item it = (FeedJob.Item) p[1];
                    if (job.cancelled()) { job.settle(it, "EDGE", "", "cancelled"); return; }
                    JsonNode r = services.translate(it.text(), job.source(), job.target());
                    if (r.path("ok").asBoolean(false) && !r.path("translation").asText("").isBlank()) {
                        if (job.settle(it, "HUB", r.path("translation").asText(), r.path("engine").asText("hub")))
                            tpl(e.getContext()).sendBody("seda:feed-store", List.of(Map.of("key", it.key(), "translation", r.path("translation").asText())));
                    } else job.settle(it, "EDGE", "", "edge-browser");
                });

        from("seda:feed-store?concurrentConsumers=1").routeId("feed-store")
                .process(e -> services.store((List<Map<String, String>>) e.getIn().getBody(List.class)));
    }
}
