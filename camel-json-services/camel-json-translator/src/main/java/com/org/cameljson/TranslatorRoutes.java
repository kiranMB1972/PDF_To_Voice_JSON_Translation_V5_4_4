/* Changes only for 'Translate JSON & speak', 'Translate all pages in background' buttons microservices */
package com.org.cameljson;

import org.apache.camel.builder.RouteBuilder;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.util.Map;

/** Camel: one SEDA queue, N workers (translator.workers) - pages are translated side by side, the page asked first is taken first. */
@Component
public class TranslatorRoutes extends RouteBuilder {
    private final HubClient hub;
    private final int workers;

    public TranslatorRoutes(HubClient hub, @Value("${translator.workers:3}") int workers) { this.hub = hub; this.workers = Math.max(1, Math.min(8, workers)); }

    @Override
    @SuppressWarnings("unchecked")
    public void configure() {
        from("seda:translate-page?concurrentConsumers=" + workers).routeId("translate-page")
                .process(e -> {
                    Map<String, Object> in = e.getIn().getBody(Map.class);
                    e.getMessage().setBody(hub.translate(str(in.get("text")), str(in.get("source")), str(in.get("target"))));
                });
    }

    static String str(Object o) { return o == null ? "" : o.toString(); }
}
