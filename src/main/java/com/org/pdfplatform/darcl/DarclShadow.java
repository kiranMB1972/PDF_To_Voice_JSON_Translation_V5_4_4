package com.org.pdfplatform.darcl;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.DisposableBean;
import org.springframework.beans.factory.InitializingBean;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Properties;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;

/**
 * V5.2 - NEW. The SHADOW DARCL: runs quietly inside the application (one daemon thread, a few TCP knocks every 5 seconds - no extra window, no extra port,
 * no extra program) and keeps logs/darcl.heartbeat fresh while no real robot is doing it, so "DARCL" shows ON at once also after Application_run.bat.
 * It only WATCHES and REPORTS (which services answer); restarting a crashed service is still the job of the robot that Run_All.bat starts - the status
 * hint says so honestly (mode=shadow). The moment a real robot beats, this class stays silent (see {@link ShadowBeat}). Switch off: darcl.shadow=false.
 */
@Component
public class DarclShadow implements InitializingBean, DisposableBean {

    private static final Logger log = LoggerFactory.getLogger(DarclShadow.class);
    private static final String DEFAULT_SERVICES = "games-service:8095,coastal-language-service:8097,language-service:8096,pdf-voice:8089";

    private final String home;
    private final boolean enabled;
    private final int mainPort;
    private volatile ScheduledExecutorService pool;
    private volatile boolean wrote;

    public DarclShadow(@Value("${darcl.home:}") String home,
                       @Value("${darcl.shadow:true}") boolean enabled,
                       @Value("${server.port:8089}") int mainPort) {
        this.home = home;
        this.enabled = enabled;
        this.mainPort = mainPort;
    }

    @Override
    public void afterPropertiesSet() {
        if (!enabled) {
            return;
        }
        ScheduledExecutorService p = Executors.newSingleThreadScheduledExecutor(r -> { Thread t = new Thread(r, "darcl-shadow"); t.setDaemon(true); return t; });
        pool = p;
        p.scheduleWithFixedDelay(this::beat, 1, 5, TimeUnit.SECONDS);       // first beat after ONE second: the chip is On when the page opens
        log.info("DARCL shadow watcher is on (watches the services; the real robot of Run_All.bat takes over when it runs)");
    }

    Path folder() {
        if (home != null && !home.isBlank()) {
            return Path.of(home).resolve("logs");
        }
        return Path.of(System.getProperty("user.dir", ".")).resolve("logs");
    }

    private List<String> services() {
        try {
            Path f = Path.of(System.getProperty("user.dir", ".")).resolve("config").resolve("robot.properties");
            if (Files.isRegularFile(f)) {
                Properties pr = new Properties();
                try (var in = Files.newBufferedReader(f, StandardCharsets.UTF_8)) {
                    pr.load(in);
                }
                List<String> s = ShadowBeat.parseServices(pr.getProperty("services"));
                if (!s.isEmpty()) {
                    return s;
                }
            }
        } catch (IOException | RuntimeException ignored) {
            // the default list below is good enough
        }
        return ShadowBeat.parseServices(DEFAULT_SERVICES);
    }

    private static boolean open(int port) {
        try (Socket s = new Socket()) {
            s.connect(new InetSocketAddress("127.0.0.1", port), 250);
            return true;
        } catch (IOException e) {
            return false;
        }
    }

    void beat() {
        try {
            Path hb = folder().resolve("darcl.heartbeat");
            long age = -1;
            String body = "";
            if (Files.isRegularFile(hb)) {
                age = System.currentTimeMillis() - Files.getLastModifiedTime(hb).toMillis();
                body = Files.readString(hb, StandardCharsets.UTF_8);
            }
            if (!ShadowBeat.shouldWrite(age, body)) {
                wrote = false;
                return;
            }
            List<String> names = services();
            List<Boolean> up = new ArrayList<>();
            for (String n : names) {
                int port = Integer.parseInt(n.substring(n.lastIndexOf(':') + 1));
                up.add(port == mainPort || open(port));                       // this application itself is certainly up
            }
            Files.createDirectories(hb.getParent());
            Files.writeString(hb, ShadowBeat.body(ProcessHandle.current().pid(), LocalDateTime.now().withNano(0).toString(), names, up), StandardCharsets.UTF_8);
            wrote = true;
        } catch (IOException | RuntimeException e) {
            log.debug("DARCL shadow beat skipped: {}", e.getMessage());     // never disturbs the application
        }
    }

    @Override
    public void destroy() {
        ScheduledExecutorService p = pool;
        if (p != null) {
            p.shutdownNow();
        }
        if (wrote) {                                                         // only our own file: a real robot's heartbeat is never touched
            try {
                Path hb = folder().resolve("darcl.heartbeat");
                if (Files.isRegularFile(hb) && Files.readString(hb, StandardCharsets.UTF_8).contains("mode=shadow")) {
                    Files.deleteIfExists(hb);
                }
            } catch (IOException ignored) {
                // nothing to clean
            }
        }
    }
}
