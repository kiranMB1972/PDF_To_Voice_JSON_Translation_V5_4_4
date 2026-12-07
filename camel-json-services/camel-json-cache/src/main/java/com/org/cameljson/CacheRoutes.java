/* Changes only for 'Translate JSON & speak', 'Translate all pages in background' buttons microservices */
package com.org.cameljson;

import org.apache.camel.builder.RouteBuilder;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;

/** Camel: storing is asynchronous (SEDA queue) - the gateway / the browser never wait for the cache to be written. */
@Component
public class CacheRoutes extends RouteBuilder {
    private final PageCache cache;

    public CacheRoutes(PageCache cache) { this.cache = cache; }

    @Override
    @SuppressWarnings("unchecked")
    public void configure() {
        from("seda:cache-store?concurrentConsumers=1&size=5000&blockWhenFull=false").routeId("cache-store")
                .process(e -> cache.putAll((List<Map<String, String>>) e.getIn().getBody(List.class)));
    }
}
