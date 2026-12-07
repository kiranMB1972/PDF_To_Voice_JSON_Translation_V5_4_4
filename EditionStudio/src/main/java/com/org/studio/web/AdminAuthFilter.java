package com.org.studio.web;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Base64;

/** One admin password (studio.admin-password / env STUDIO_ADMIN_PASSWORD) protects /api/studio/**. The app refuses to start with an empty or default password unless studio.allow-weak-password=true (local test only). */
@Component
public class AdminAuthFilter extends OncePerRequestFilter {
    private final byte[] want;

    public AdminAuthFilter(@Value("${studio.admin-password:}") String pw, @Value("${studio.allow-weak-password:false}") boolean weak) {
        if (!weak && (pw == null || pw.length() < 8 || pw.equalsIgnoreCase("change-me") || pw.equalsIgnoreCase("password")))
            throw new IllegalStateException("Set STUDIO_ADMIN_PASSWORD (at least 8 characters, not 'change-me') before starting Edition Studio.");
        this.want = (pw == null ? "" : pw).getBytes(StandardCharsets.UTF_8);
    }

    @Override protected boolean shouldNotFilter(HttpServletRequest r) { return !r.getRequestURI().startsWith("/api/studio/"); }

    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain) throws ServletException, IOException {
        String h = req.getHeader("Authorization");
        if (h != null && h.startsWith("Basic ")) {
            try {
                String dec = new String(Base64.getDecoder().decode(h.substring(6)), StandardCharsets.UTF_8);
                String given = dec.substring(dec.indexOf(':') + 1);
                if (MessageDigest.isEqual(given.getBytes(StandardCharsets.UTF_8), want)) { chain.doFilter(req, res); return; }
            } catch (IllegalArgumentException ignored) { /* falls through to 401 */ }
        }
        res.setStatus(401);
        res.setContentType("application/json");
        res.getWriter().write("{\"error\":\"Admin password needed.\"}");
    }
}
