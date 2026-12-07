package com.org.pdfplatform.pageahead;

import com.org.pdfplatform.activity.ActivityLogService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * V5.4.3 - READ-ONLY PC check (DARCL's eyes on the machine): at start, on a virtual thread, it notes the Microsoft Edge version, the video (GPU) driver and
 * the sound devices of this PC into the application log and the activity log, and warns when Edge is old. It INSTALLS NOTHING and changes nothing:
 * driver updates on old school PCs belong to Windows Update / the PC maker (a wrong video driver can leave a black screen), and the video driver does not
 * decide translation speed. Windows only; other systems answer "not Windows". Switch off with {@code pc-check.enabled=false}.
 * <pre>GET /api/v1/pc-check   the last result</pre>
 */
@RestController
@RequestMapping("/api/v1/pc-check")
public class PcCheckController {

    private static final Logger log = LoggerFactory.getLogger(PcCheckController.class);
    static final int EDGE_MIN_MAJOR = 120;

    private static final String SCRIPT = String.join("; ",
            "$ErrorActionPreference='SilentlyContinue'",
            "$e=@('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe','C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe') | ?{Test-Path $_} | select -First 1",
            "if($e){'EDGE=' + (Get-Item $e).VersionInfo.ProductVersion}",
            "Get-CimInstance Win32_VideoController | %{ 'GPU=' + $_.Name + ' / driver ' + $_.DriverVersion + ' / ' + $_.DriverDate.ToString('yyyy-MM-dd') }",
            "Get-CimInstance Win32_SoundDevice | %{ 'SOUND=' + $_.Name + ' / ' + $_.Status }",
            "$o=Get-CimInstance Win32_OperatingSystem; 'OS=' + $o.Caption + ' ' + $o.Version + ' (' + $o.OSArchitecture + '), RAM ' + [math]::Round($o.TotalVisibleMemorySize/1MB,1) + ' GB'");

    private final boolean enabled;
    private final ObjectProvider<ActivityLogService> activity;
    private volatile Map<String, Object> last = Map.of("state", "not checked yet");

    public PcCheckController(@Value("${pc-check.enabled:true}") boolean enabled, ObjectProvider<ActivityLogService> activity) {
        this.enabled = enabled;
        this.activity = activity;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void atStart() {
        if (enabled) { Thread.ofVirtual().name("pc-check").start(this::check); }
    }

    @GetMapping
    public Map<String, Object> result() { return last; }

    void check() {
        Map<String, Object> m = new LinkedHashMap<>();
        if (!System.getProperty("os.name", "").toLowerCase().contains("win")) {
            m.put("state", "not Windows - nothing to check");
            last = m;
            return;
        }
        List<String> gpu = new ArrayList<>(), sound = new ArrayList<>(), warn = new ArrayList<>();
        try {
            Process p = new ProcessBuilder("powershell", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", SCRIPT).redirectErrorStream(true).start();
            String out;
            try (InputStream in = p.getInputStream()) { out = new String(in.readAllBytes(), StandardCharsets.UTF_8); }
            if (!p.waitFor(40, TimeUnit.SECONDS)) { p.destroyForcibly(); }
            for (String line : out.split("\\R")) {
                String l = line.trim();
                if (l.startsWith("EDGE=")) { m.put("edge", l.substring(5)); }
                else if (l.startsWith("GPU=")) { gpu.add(l.substring(4)); }
                else if (l.startsWith("SOUND=")) { sound.add(l.substring(6)); }
                else if (l.startsWith("OS=")) { m.put("os", l.substring(3)); }
            }
        } catch (Exception e) {
            m.put("state", "could not ask Windows: " + e.getClass().getSimpleName());
            last = m;
            return;
        }
        m.put("gpu", gpu);
        m.put("sound", sound);
        int major = edgeMajor(String.valueOf(m.getOrDefault("edge", "")));
        if (major < 0) { warn.add("Microsoft Edge was not found in Program Files."); }
        else if (major < EDGE_MIN_MAJOR) { warn.add("Microsoft Edge " + m.get("edge") + " is old - open edge://settings/help once while online to update it (newer voices and translator)."); }
        if (sound.isEmpty()) { warn.add("No sound device found - the voice cannot be heard."); }
        else if (sound.stream().noneMatch(s -> s.endsWith("/ OK"))) { warn.add("No sound device reports OK - check the speaker / sound driver."); }
        m.put("warnings", warn);
        m.put("state", "checked (read-only, nothing installed)");
        last = m;
        String summary = "PC check: Edge " + m.getOrDefault("edge", "?") + " | GPU " + String.join("; ", gpu) + " | sound " + String.join("; ", sound) + " | " + m.getOrDefault("os", "");
        log.info(summary);
        warn.forEach(w -> log.warn("PC check: {}", w));
        ActivityLogService a = activity.getIfAvailable();
        if (a != null) {
            List<Map<String, Object>> lines = new ArrayList<>();
            lines.add(Map.of("type", "ACTION", "source", "pc-check", "text", summary));
            warn.forEach(w -> lines.add(Map.of("type", "WARN", "source", "pc-check", "text", w)));
            a.write(lines);
        }
    }

    static int edgeMajor(String v) {
        Matcher mm = Pattern.compile("^(\\d+)\\.").matcher(v == null ? "" : v.trim());
        return mm.find() ? Integer.parseInt(mm.group(1)) : -1;
    }
}
