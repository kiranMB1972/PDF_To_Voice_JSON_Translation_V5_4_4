package com.org.pdfplatform.dbsecret;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.env.EnvironmentPostProcessor;
import org.springframework.core.Ordered;
import org.springframework.core.env.ConfigurableEnvironment;
import org.springframework.core.env.MapPropertySource;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.Reader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Properties;
import java.util.concurrent.TimeUnit;

/**
 * V5.2.5 - NEW (its own class; WindowsEnvFallback and application.yml are unchanged).
 * School login kept failing with "Access denied for user 'avnadmin' (using password: NO)" although DBeaver connects: DBeaver keeps its OWN saved copy of
 * the password, the app only had ${AIVEN_PASSWORD:} - and on that PC the app process did not get it. This runs LAST, and only when the effective
 * spring.datasource.password is still EMPTY. It then looks, in this order, and takes the first password it finds:
 * <ol>
 *   <li>%USERPROFILE%\.pdfvoice\db-secret.properties - written by Set_School_DB_Password.bat; outside every release folder, so it survives every new version zip</li>
 *   <li>config\db-secret.properties next to the application jar and up to three folders above it (an edition run from dist\ still finds the main folder's file)</li>
 *   <li>the Windows user / machine environment saved in the registry (full path to reg.exe - works even when PATH is cut down) - AIVEN_PASSWORD, SPRING_DATASOURCE_PASSWORD, DB_PASSWORD</li>
 *   <li>the same through PowerShell [Environment]::GetEnvironmentVariable (when reg.exe is blocked by a school policy)</li>
 * </ol>
 * The found value is put FIRST (it only fills an empty password; a password already given is never touched). Values are never printed; {@link #report()}
 * says only WHERE it looked and whether something was there - shown on the School "database not reachable" card and at GET /api/v1/dbcheck.
 */
public class DbSecretLocator implements EnvironmentPostProcessor, Ordered {

    static final String[] VARS = {"AIVEN_PASSWORD", "SPRING_DATASOURCE_PASSWORD", "DB_PASSWORD"};
    private static final List<String> REPORT = Collections.synchronizedList(new ArrayList<>());
    private static volatile String source = "";

    @Override
    public int getOrder() {
        return Ordered.LOWEST_PRECEDENCE;
    }

    @Override
    public void postProcessEnvironment(ConfigurableEnvironment env, SpringApplication app) {
        REPORT.clear();
        try {
            String now = env.getProperty("spring.datasource.password", "");
            if (!now.isBlank()) {
                source = "given to the app (environment variable or config file)";
                REPORT.add("password: given to the app at start");
                return;
            }
            REPORT.add("password: NOT given at start (AIVEN_PASSWORD / SPRING_DATASOURCE_PASSWORD / config\\db-secret.properties were empty in this process)");
            Map<String, Object> found = new LinkedHashMap<>();
            for (Path p : candidateFiles()) {
                if (fromFile(p, found)) {
                    source = p.toString();
                    break;
                }
            }
            if (found.isEmpty() && isWindows()) {
                for (String v : VARS) {
                    String val = registry("HKCU\\Environment", v);
                    String where = "Windows user variable " + v;
                    if (val == null) {
                        val = registry("HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Environment", v);
                        where = "Windows system variable " + v;
                    }
                    if (val == null) {
                        val = powershell(v);
                        where = "Windows variable " + v + " (PowerShell)";
                    }
                    REPORT.add(where + ": " + (val == null ? "not set" : "FOUND"));
                    if (val != null) {
                        found.put("spring.datasource.password", val);
                        source = where;
                        break;
                    }
                }
            }
            if (!found.isEmpty()) {
                env.getPropertySources().addFirst(new MapPropertySource("dbSecretLocator", found));
                System.out.println("[db] school database password taken from: " + source + " (value not shown)");
            } else {
                source = "";
                System.out.println("[db] no school database password found - run Set_School_DB_Password.bat once (the PDF reader works without it)");
            }
        } catch (Exception e) {
            REPORT.add("search stopped: " + e.getClass().getSimpleName());
        }
    }

    static List<Path> candidateFiles() {
        List<Path> out = new ArrayList<>();
        String home = System.getProperty("user.home", "");
        if (!home.isBlank()) {
            out.add(Path.of(home, ".pdfvoice", "db-secret.properties"));
        }
        try {
            Path jar = Path.of(DbSecretLocator.class.getProtectionDomain().getCodeSource().getLocation().toURI()).toAbsolutePath();
            Path dir = Files.isDirectory(jar) ? jar : jar.getParent();
            for (int i = 0; i < 4 && dir != null; i++, dir = dir.getParent()) {
                out.add(dir.resolve("config").resolve("db-secret.properties"));
            }
        } catch (Exception ignore) {
            // no code source (tests): the home file is enough
        }
        Path wd = Path.of(System.getProperty("user.dir", ".")).toAbsolutePath();      // the folder the app was started in, and up to three above it (a fat jar has no plain path)
        for (int i = 0; i < 4 && wd != null; i++, wd = wd.getParent()) {
            out.add(wd.resolve("config").resolve("db-secret.properties"));
        }
        return out.stream().map(Path::normalize).distinct().toList();
    }

    static boolean fromFile(Path p, Map<String, Object> found) {
        if (!Files.isRegularFile(p)) {
            REPORT.add(p + ": not there");
            return false;
        }
        Properties pr = new Properties();
        try (Reader r = Files.newBufferedReader(p, StandardCharsets.UTF_8)) {
            pr.load(r);
        } catch (Exception e) {
            REPORT.add(p + ": cannot be read");
            return false;
        }
        String pw = pr.getProperty("spring.datasource.password", pr.getProperty("AIVEN_PASSWORD", "")).trim();
        if (pw.isEmpty() || pw.startsWith("PUT-THE-")) {
            REPORT.add(p + ": there, but the password line is empty / still the example text");
            return false;
        }
        found.put("spring.datasource.password", pw);
        String user = pr.getProperty("spring.datasource.username", pr.getProperty("AIVEN_USER", "")).trim();
        if (!user.isEmpty()) {
            found.put("spring.datasource.username", user);
        }
        REPORT.add(p + ": FOUND");
        return true;
    }

    private static boolean isWindows() {
        return System.getProperty("os.name", "").toLowerCase().contains("win");
    }

    private static String registry(String key, String name) {
        String root = System.getenv().getOrDefault("SystemRoot", "C:\\Windows");
        return parse(run(root + "\\System32\\reg.exe", "query", key, "/v", name), name);
    }

    private static String powershell(String name) {
        String root = System.getenv().getOrDefault("SystemRoot", "C:\\Windows");
        String ps = root + "\\System32\\WindowsPowerShell\\v1.0\\powershell.exe";
        String cmd = "$v=[Environment]::GetEnvironmentVariable('" + name + "','User'); if(-not $v){$v=[Environment]::GetEnvironmentVariable('" + name + "','Machine')}; if($v){[Console]::Out.Write($v)}";
        String out = run(ps, "-NoProfile", "-NonInteractive", "-Command", cmd);
        return out == null || out.isBlank() ? null : out.strip();
    }

    private static String run(String... cmd) {
        try {
            Process p = new ProcessBuilder(cmd).redirectErrorStream(true).start();
            StringBuilder out = new StringBuilder();
            try (BufferedReader r = new BufferedReader(new InputStreamReader(p.getInputStream(), StandardCharsets.UTF_8))) {
                String line;
                while ((line = r.readLine()) != null) {
                    out.append(line).append('\n');
                }
            }
            if (!p.waitFor(6, TimeUnit.SECONDS)) {
                p.destroyForcibly();
                return null;
            }
            return p.exitValue() == 0 ? out.toString() : null;
        } catch (Exception e) {
            return null;
        }
    }

    /** reg.exe output: "    NAME    REG_SZ    value" */
    static String parse(String regOutput, String name) {
        if (regOutput == null) {
            return null;
        }
        for (String line : regOutput.split("\\r?\\n")) {
            String t = line.strip();
            String[] parts = t.split("\\s{2,}|\\t", 3);
            if (parts.length == 3 && parts[0].equalsIgnoreCase(name) && parts[1].startsWith("REG_") && !parts[2].isBlank()) {
                return parts[2].strip();
            }
        }
        return null;
    }

    /** Where it looked and what it found - never a value. */
    public static List<String> report() {
        synchronized (REPORT) {
            return List.copyOf(REPORT);
        }
    }

    public static String source() {
        return source;
    }

    public static String shortReport() {
        return String.join("; ", report());
    }
}
