package com.org.pdfplatform.prewarm;

import com.org.pdfplatform.service.DocumentIntelligenceService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.event.EventListener;

import java.nio.file.Path;
import java.time.Duration;

/**
 * V5.2.2 - NEW. Wiring of the start-up pre-translation (package {@code prewarm}, its own controller {@link PrewarmController}).
 * Nothing in the existing services is changed. Settings: {@code app.prewarm.*} in application.yml.
 */
@Configuration
public class PrewarmConfig {

    private static final Logger log = LoggerFactory.getLogger(PrewarmConfig.class);

    /** The permanent home: %LOCALAPPDATA%\PdfVoiceAndGames\prewarm (Windows) or ~/.pdfvoice/prewarm - outside every release folder, never emptied at start. */
    static Path home(String configured) {
        if (configured != null && !configured.isBlank()) {
            return Path.of(configured.strip());
        }
        String local = System.getenv("LOCALAPPDATA");
        if (local != null && !local.isBlank()) {
            return Path.of(local, "PdfVoiceAndGames", "prewarm");
        }
        return Path.of(System.getProperty("user.home"), ".pdfvoice", "prewarm");
    }

    @Bean
    public PrewarmStore prewarmStore(@Value("${app.prewarm.dir:}") String dir) {
        PrewarmStore s = new PrewarmStore(home(dir));
        log.info("DARCL pre-translate store (permanent): {}", s.root());
        return s;
    }

    @Bean(destroyMethod = "close")
    public PrewarmService prewarmService(DocumentIntelligenceService reader, PrewarmStore store,
                                         @Value("${coastal.service.url:http://localhost:8097/api/v1/coastal}") String hubUrl,
                                         @Value("${app.prewarm.enabled:true}") boolean enabled,
                                         @Value("${app.prewarm.pages:2}") int pages,
                                         @Value("${app.prewarm.languages:2}") int languages,
                                         @Value("${app.prewarm.parallel:4}") int parallel,
                                         @Value("${app.prewarm.scan-downloads:true}") boolean scanDownloads,
                                         @Value("${app.prewarm.downloads-dir:}") String downloads,
                                         @Value("${app.prewarm.recent-pdfs:10}") int recent,
                                         @Value("${app.prewarm.max-pdf-mb:150}") long maxMb,
                                         @Value("${app.prewarm.hub-wait-seconds:120}") long hubWait,
                                         @Value("${app.prewarm.default-language:kn}") String defaultLanguage) {
        Path dl = downloads == null || downloads.isBlank() ? Path.of(System.getProperty("user.home"), "Downloads") : Path.of(downloads.strip());
        PrewarmService.Settings cfg = new PrewarmService.Settings(enabled, Math.max(1, Math.min(6, pages)), Math.max(1, Math.min(4, languages)),
                Math.max(1, Math.min(8, parallel)), scanDownloads, dl, Math.max(1, recent), Math.max(1, maxMb) * 1024 * 1024,
                Duration.ofSeconds(Math.max(5, hubWait)), PrewarmStore.validLang(defaultLanguage) ? defaultLanguage : "kn");
        return new PrewarmService(reader, store, new HubClient(hubUrl, Duration.ofSeconds(30)), cfg);
    }

    /** DARCL starts the job by itself the moment the application is up - no click, no batch file needed (the batch files only show the result). */
    @Bean
    public StartupTrigger prewarmStartupTrigger(PrewarmService service) {
        return new StartupTrigger(service);
    }

    public static class StartupTrigger {
        private final PrewarmService service;

        StartupTrigger(PrewarmService service) {
            this.service = service;
        }

        @EventListener(ApplicationReadyEvent.class)
        public void onReady() {
            service.run("startup");                     // async (virtual thread): the application is never held up by it
        }
    }
}
