package com.org.pdfplatform.school.service;

import com.org.pdfplatform.school.model.Role;
import com.org.pdfplatform.school.model.SchoolUser;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.io.Reader;
import java.io.Writer;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.Locale;
import java.util.Optional;
import java.util.Properties;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

/**
 * V5.3.0 - NEW. ALWAYS-AVAILABLE ADMIN LOGIN. The admin's login is checked against the Aiven cloud MySQL database exactly as before (nothing in that path changed).
 * Only when Aiven cannot be reached, this class answers instead, from two places that hold ONLY the BCrypt hash of the admin password (never the password):
 *   1. a second, free online MySQL-compatible database (TiDB Cloud Serverless, a 2nd free Aiven service, FreeSQLDatabase ...), table sch_admin_backup,
 *      set with the environment variables FALLBACK_DB_URL / FALLBACK_DB_USER / FALLBACK_DB_PASSWORD  (jdbc:mysql://host:port/db?sslMode=REQUIRED);
 *   2. a small local file  %USERPROFILE%\.pdfvoice\admin-cache.properties  (outside every release folder), refreshed at every successful admin login.
 * Both are filled in the background (async, CompletableFuture on virtual threads) after each successful Aiven admin login, so the login never waits for them.
 * Offline mode is deliberately small: the admin can sign in and use the switches (/school/api/admin/features); every other School screen keeps saying the database is offline.
 */
@Component
public class AdminFallback {
    public static final long OFFLINE_ID = -1L;
    private static final Logger log = LoggerFactory.getLogger(AdminFallback.class);
    private static final ExecutorService VT = Executors.newVirtualThreadPerTaskExecutor();
    private final String url, dbUser, dbPass;
    private final Path cache;
    private volatile String offlineUser = "admin";

    public AdminFallback(@Value("${FALLBACK_DB_URL:}") String url, @Value("${FALLBACK_DB_USER:}") String dbUser, @Value("${FALLBACK_DB_PASSWORD:}") String dbPass,
                         @Value("${school.fallback.cache:${user.home}/.pdfvoice/admin-cache.properties}") String cache) {
        this.url = url == null ? "" : url.trim(); this.dbUser = dbUser; this.dbPass = dbPass; this.cache = Path.of(cache);
    }

    public boolean enabled() { return !url.isEmpty() || Files.isRegularFile(cache); }
    public boolean remoteConfigured() { return !url.isEmpty(); }

    /** called after a successful ADMIN login against Aiven: refreshes both backups in the background; never throws, never delays the login. */
    public void remember(String username, String hash) {
        if (username == null || hash == null || hash.isEmpty()) return;
        String key = username.trim().toLowerCase(Locale.ROOT);
        CompletableFuture.runAsync(() -> writeCache(key, hash), VT).exceptionally(t -> { log.warn("Admin cache not written: {}", t.getMessage()); return null; });
        if (!url.isEmpty()) CompletableFuture.runAsync(() -> pushRemote(key, hash), VT).exceptionally(t -> { log.warn("Backup database not updated: {}", t.getMessage()); return null; });
    }

    /** checks the typed password against the backups: the online backup database and the local file are asked together, the fresher online answer wins. */
    public CompletableFuture<Optional<SchoolUser>> verify(String username, String password, PasswordEncoder encoder) {
        String key = username == null ? "" : username.trim().toLowerCase(Locale.ROOT);
        CompletableFuture<Optional<String>> local = CompletableFuture.supplyAsync(() -> readCache(key), VT);
        CompletableFuture<Optional<String>> remote = url.isEmpty() ? CompletableFuture.completedFuture(Optional.<String>empty())
                : CompletableFuture.supplyAsync(() -> readRemote(key), VT).orTimeout(6, TimeUnit.SECONDS).exceptionally(t -> Optional.<String>empty());
        return remote.thenCombine(local, (r, l) -> r.isPresent() ? r : l).thenApply(h -> {
            if (h.isEmpty() || password == null || !encoder.matches(password, h.get())) return Optional.<SchoolUser>empty();
            offlineUser = username.trim();
            return Optional.of(offlineAdmin());
        });
    }

    public SchoolUser offlineAdmin() {
        SchoolUser u = new SchoolUser();
        u.setId(OFFLINE_ID); u.setUsername(offlineUser); u.setRole(Role.ADMIN); u.setFullName(offlineUser + " (offline mode)"); u.setActive(true); u.setMustChangePassword(false);
        return u;
    }

    private synchronized void writeCache(String key, String hash) {
        try {
            Properties p = new Properties();
            if (Files.isRegularFile(cache)) try (Reader r = Files.newBufferedReader(cache, StandardCharsets.UTF_8)) { p.load(r); }
            if (hash.equals(p.getProperty("admin." + key))) return;
            p.setProperty("admin." + key, hash);
            if (cache.getParent() != null) Files.createDirectories(cache.getParent());
            try (Writer w = Files.newBufferedWriter(cache, StandardCharsets.UTF_8)) { p.store(w, "BCrypt hashes of the school admin (offline login). No passwords."); }
            try { cache.toFile().setReadable(false, false); cache.toFile().setReadable(true, true); cache.toFile().setWritable(false, false); cache.toFile().setWritable(true, true); } catch (RuntimeException ignored) { /* best effort */ }
        } catch (IOException e) { log.warn("Admin cache not written: {}", e.getMessage()); }
    }

    private Optional<String> readCache(String key) {
        try {
            if (!Files.isRegularFile(cache)) return Optional.empty();
            Properties p = new Properties();
            try (Reader r = Files.newBufferedReader(cache, StandardCharsets.UTF_8)) { p.load(r); }
            return Optional.ofNullable(p.getProperty("admin." + key));
        } catch (IOException e) { return Optional.empty(); }
    }

    private Connection connect() throws java.sql.SQLException {
        DriverManager.setLoginTimeout(5);
        return DriverManager.getConnection(url, dbUser, dbPass);
    }

    private void pushRemote(String key, String hash) {
        try (Connection c = connect()) {
            try (Statement s = c.createStatement()) {
                s.execute("CREATE TABLE IF NOT EXISTS sch_admin_backup (username VARCHAR(60) NOT NULL PRIMARY KEY, password_hash VARCHAR(100) NOT NULL, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)");
            }
            try (PreparedStatement ps = c.prepareStatement("REPLACE INTO sch_admin_backup (username, password_hash) VALUES (?, ?)")) { ps.setString(1, key); ps.setString(2, hash); ps.executeUpdate(); }
        } catch (java.sql.SQLException e) { log.warn("Backup database not updated: {}", e.getMessage()); }
    }

    private Optional<String> readRemote(String key) {
        try (Connection c = connect(); PreparedStatement ps = c.prepareStatement("SELECT password_hash FROM sch_admin_backup WHERE username = ?")) {
            ps.setString(1, key);
            try (ResultSet rs = ps.executeQuery()) { return rs.next() ? Optional.ofNullable(rs.getString(1)) : Optional.<String>empty(); }
        } catch (java.sql.SQLException e) { return Optional.empty(); }
    }
}
