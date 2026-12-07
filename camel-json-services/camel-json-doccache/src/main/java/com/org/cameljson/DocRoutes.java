/* V5.0.2 - NEW separate Camel microservice: the document page cache. */
package com.org.cameljson;

import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import org.apache.camel.builder.RouteBuilder;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.stereotype.Component;

import java.nio.file.Path;
import java.util.Map;

/** Camel route "doc-store": writing pages to the disk is asynchronous (SEDA queue) - the browser never waits for the disk. */
@Component
public class DocRoutes extends RouteBuilder {
    public static final String STORE = "seda:doc-store";
    private final DocStore store;

    public DocRoutes(DocStore store) { this.store = store; }

    /** body: {"key": "...", "name": "...", "pages": {1: "text", 2: "text"}} */
    @Override
    @SuppressWarnings("unchecked")
    public void configure() {
        from(STORE + "?concurrentConsumers=1&size=2000&blockWhenFull=false").routeId("doc-store")
                .process(e -> {
                    Map<String, Object> b = e.getIn().getBody(Map.class);
                    store.put((String) b.get("key"), (String) b.get("name"), (Map<Integer, String>) b.get("pages"));
                });
    }

    @Bean
    public static DocStore docStore(@Value("${doccache.folder:}") String folder, @Value("${doccache.max-mb:300}") long maxMb) {
        Path dir = folder == null || folder.isBlank() ? Path.of(System.getProperty("java.io.tmpdir"), "pdf-voice-doc-cache") : Path.of(folder);
        return new DocStore(dir, maxMb * 1048576L);
    }

    /** clean at start (leftovers of a crash) and at stop (nothing a child read stays on the PC) */
    @Component
    public static class Lifecycle {
        private final DocStore store;
        public Lifecycle(DocStore store) { this.store = store; }
        @PostConstruct void start() { store.clear(); }
        @PreDestroy void stop() { store.clear(); }
    }
}
