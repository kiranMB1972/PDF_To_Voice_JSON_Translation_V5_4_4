package com.org.pdfplatform.awake;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

/**
 * V5.4.4 - NEW. Any real request (Analyze, Play, a translation, the School login ...) ends a rest of the {@link AwakeService} at once - before the
 * request itself is handled, and without waiting (the priority change runs in the background). The guard's own calls are not counted.
 * The request is never changed, delayed or refused.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 5)
public class AwakeWakeFilter extends OncePerRequestFilter {
    private final AwakeService awake;

    public AwakeWakeFilter(AwakeService awake) { this.awake = awake; }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String p = request.getRequestURI();
        return p == null || !p.startsWith("/api/") || p.startsWith("/api/v1/awake/");
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain) throws ServletException, IOException {
        try { awake.touch(request.getRequestURI()); } catch (RuntimeException ignored) { /* the guard never stops a request */ }
        chain.doFilter(request, response);
    }
}
