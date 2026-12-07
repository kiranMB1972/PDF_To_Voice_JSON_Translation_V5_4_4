package com.org.studio.jobs;

import com.org.studio.core.EditionPackager;
import com.org.studio.notify.Notifier;
import com.org.studio.store.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.nio.file.Path;

/** Runs ONE build: package the ZIP, record the result, send the notice. Called by the dispatcher (in-process virtual thread, or a RabbitMQ listener). Idempotent: a repeated message for a finished build does nothing. */
@Service
public class BuildService {
    private static final Logger log = LoggerFactory.getLogger(BuildService.class);
    private final EditionRepository editions;
    private final BuildRepository builds;
    private final Notifier notifier;
    private final Path template, out;

    public BuildService(EditionRepository editions, BuildRepository builds, Notifier notifier,
                        @Value("${studio.template-dir:template}") String template, @Value("${studio.output-dir:output}") String out) {
        this.editions = editions; this.builds = builds; this.notifier = notifier; this.template = Path.of(template); this.out = Path.of(out);
    }

    public Path template() { return template; }
    public Path output() { return out; }

    public void run(long buildId) {
        BuildEntity b = builds.findById(buildId).orElse(null);
        if (b == null || b.getStatus() == BuildEntity.Status.DONE || b.getStatus() == BuildEntity.Status.RUNNING) return;
        EditionEntity e = editions.findBySlug(b.getEditionSlug()).orElse(null);
        try {
            if (e == null) throw new IllegalStateException("Edition " + b.getEditionSlug() + " no longer exists.");
            b.running();
            try { b = builds.saveAndFlush(b); } catch (org.springframework.dao.OptimisticLockingFailureException race) { return; }   // another worker already took it
            Path zip = EditionPackager.build(e.toSpec(), template, out);
            b.done(zip.getFileName().toString()); builds.save(b);
            notifier.send(e.getContactEmail(), e.getContactPhone(), "Edition ready", e.getSlug() + " is ready to download in Edition Studio.");
        } catch (Exception ex) {
            log.warn("Build {} failed: {}", buildId, ex.toString());
            b.failed(ex.getMessage()); builds.save(b);
        }
    }
}
