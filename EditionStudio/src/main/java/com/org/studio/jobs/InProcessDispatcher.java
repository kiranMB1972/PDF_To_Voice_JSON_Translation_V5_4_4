package com.org.studio.jobs;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Semaphore;

/** Default: virtual threads, at most 2 builds at the same time (a ZIP build is disk-bound). Nothing extra to install. */
@Component
@ConditionalOnProperty(name = "studio.queue", havingValue = "memory", matchIfMissing = true)
public class InProcessDispatcher implements BuildDispatcher {
    private final ExecutorService pool = Executors.newVirtualThreadPerTaskExecutor();
    private final Semaphore slots = new Semaphore(2);
    private final BuildService service;
    public InProcessDispatcher(BuildService service) { this.service = service; }

    @Override public void dispatch(long id) {
        pool.submit(() -> { slots.acquireUninterruptibly(); try { service.run(id); } finally { slots.release(); } });
    }
}
