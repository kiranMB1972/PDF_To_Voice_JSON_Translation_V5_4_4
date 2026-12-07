package com.org.pdfplatform.features;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.io.Reader;
import java.io.Writer;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Properties;

/**
 * V5.0.1 - NEW. Switches the school admin can turn on / off from the Admin screen (School Login -> Admin). Kept in config/features.properties next to
 * the application, so the choice survives a restart; the default comes from the edition (app.features.deep-female-adults, true when not set).
 *   deepFemaleAdults - the "Deep Voiced Female" + Adults (18+) combo button in the top line
 *   cosmosEnabled    - V5.3.0: the optional Cosmos pass-time (own server cosmos-service, port 8106). Default OFF; only the Admin switches it on.
 */
@Component
public class FeatureFlags {
    private static final Logger log = LoggerFactory.getLogger(FeatureFlags.class);
    static final String DEEP = "deep-female-adults";
    private final Path file;
    private final boolean deepDefault;
    private volatile Boolean deep;
    static final String COSMOS = "cosmos-enabled";
    private volatile Boolean cosmos;

    public FeatureFlags(@Value("${app.features.file:config/features.properties}") String file,
                        @Value("${app.features.deep-female-adults:false}") boolean deepDefault) {   /* V5.2.2 SCHOOL EDITION: default was true */
        this.file = Path.of(file);
        this.deepDefault = deepDefault;
    }

    public synchronized boolean deepFemaleAdults() {
        if (deep == null) deep = read().map(p -> Boolean.parseBoolean(p.getProperty(DEEP, String.valueOf(deepDefault)))).orElse(deepDefault);
        return deep;
    }

    /** V5.3.0: the Cosmos pass-time. Default false - nothing of it is shown or started until the Admin turns it on. */
    public synchronized boolean cosmosEnabled() {
        if (cosmos == null) cosmos = read().map(p -> Boolean.parseBoolean(p.getProperty(COSMOS, "false"))).orElse(false);
        return cosmos;
    }

    public synchronized void setCosmosEnabled(boolean on) {
        cosmos = on;
        Properties p = read().orElseGet(Properties::new);
        p.setProperty(COSMOS, String.valueOf(on));
        try {
            if (file.getParent() != null) Files.createDirectories(file.getParent());
            try (Writer w = Files.newBufferedWriter(file, StandardCharsets.UTF_8)) { p.store(w, "Switches set by the school admin (Admin screen). Delete this file to go back to the edition defaults."); }
        } catch (IOException e) {
            log.warn("Could not save {} ({}) - the switch is kept until the application stops", file, e.getMessage());
        }
    }

    public synchronized void setDeepFemaleAdults(boolean on) {
        deep = on;
        Properties p = read().orElseGet(Properties::new);
        p.setProperty(DEEP, String.valueOf(on));
        try {
            if (file.getParent() != null) Files.createDirectories(file.getParent());
            try (Writer w = Files.newBufferedWriter(file, StandardCharsets.UTF_8)) { p.store(w, "Switches set by the school admin (Admin screen). Delete this file to go back to the edition defaults."); }
        } catch (IOException e) {
            log.warn("Could not save {} ({}) - the switch is kept until the application stops", file, e.getMessage());
        }
    }

    public Map<String, Object> all() {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("cosmosEnabled", cosmosEnabled());   // V5.3.0
        /* V5.2.2 SCHOOL EDITION: switched off (private edition only)
        m.put("deepFemaleAdults", deepFemaleAdults());
        */
        return m;
    }

    private java.util.Optional<Properties> read() {
        if (!Files.isRegularFile(file)) return java.util.Optional.empty();
        Properties p = new Properties();
        try (Reader r = Files.newBufferedReader(file, StandardCharsets.UTF_8)) { p.load(r); return java.util.Optional.of(p); }
        catch (IOException e) { return java.util.Optional.empty(); }
    }
}
