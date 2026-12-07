package com.org.pdfplatform.config;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.env.EnvironmentPostProcessor;
import org.springframework.core.env.ConfigurableEnvironment;
import org.springframework.core.env.MapPropertySource;

/**
 * V5.2.3 - "School database not reachable: Access denied for user 'avnadmin' (using password: NO)".
 * DBeaver reads the Windows environment fresh every time it starts; a Java process only sees the variables that existed when ITS
 * parent (IntelliJ, a command window, the robot) was started. So AIVEN_PASSWORD / AIVEN_USER, set later with Windows "Environment variables",
 * were invisible to the app although DBeaver worked.
 * This hook runs only on Windows and only when such a variable is MISSING from the process: it reads the saved value from the Windows
 * registry (user, then machine) with the built-in "reg query" and offers it as the LOWEST-priority property source. Nothing that is already set
 * (SPRING_DATASOURCE_PASSWORD, config/db-secret.properties, a real AIVEN_PASSWORD) is ever overridden. The value is never logged.
 */
public class WindowsEnvFallback implements EnvironmentPostProcessor {

    static final String[] NAMES = {"AIVEN_PASSWORD", "AIVEN_USER", "SPRING_DATASOURCE_PASSWORD", "DB_USER", "DB_HOST", "DB_PORT", "DB_NAME"};
    private static final Pattern LINE = Pattern.compile("^\\s*(\\S+)\\s+REG_(?:EXPAND_)?SZ\\s+(.*)$");

    @Override
    public void postProcessEnvironment(ConfigurableEnvironment env, SpringApplication app) {
        try {
            if (!System.getProperty("os.name", "").toLowerCase().contains("win")) {
                return;
            }
            Map<String, Object> found = new HashMap<>();
            for (String n : NAMES) {
                if (env.getProperty(n) == null) {                  // not in the process environment, not in any property file
                    String v = fromRegistry("HKCU\\Environment", n);
                    if (v == null) {
                        v = fromRegistry("HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Environment", n);
                    }
                    if (v != null && !v.isEmpty()) {
                        found.put(n, v);
                    }
                }
            }
            if (!found.isEmpty()) {
                env.getPropertySources().addLast(new MapPropertySource("windowsEnvFallback", found));
                System.out.println("[env] read from the Windows settings (the app was started before they were set): " + String.join(", ", found.keySet()) + " (values not shown)");
            }
        } catch (Exception ignore) {
            // a convenience only: the normal ways of giving the password still work
        }
    }

    static String fromRegistry(String key, String name) {
        try {
            Process p = new ProcessBuilder("reg", "query", key, "/v", name).redirectErrorStream(true).start();
            StringBuilder out = new StringBuilder();
            try (BufferedReader r = new BufferedReader(new InputStreamReader(p.getInputStream(), StandardCharsets.UTF_8))) {
                String line;
                while ((line = r.readLine()) != null) {
                    out.append(line).append('\n');
                }
            }
            if (!p.waitFor(3, TimeUnit.SECONDS)) {
                p.destroyForcibly();
                return null;
            }
            return parse(out.toString(), name);
        } catch (Exception e) {
            return null;
        }
    }

    static String parse(String regOutput, String name) {
        for (String line : regOutput.split("\\r?\\n")) {
            Matcher m = LINE.matcher(line);
            if (m.matches() && m.group(1).equalsIgnoreCase(name)) {
                return m.group(2).trim();
            }
        }
        return null;
    }
}
