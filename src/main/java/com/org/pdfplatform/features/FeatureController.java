package com.org.pdfplatform.features;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/** V5.0.1 - NEW. GET /api/v1/features - read by the main page (js/deep-female.js). Only the admin can change them (/school/api/admin/features). */
@RestController
@RequestMapping("/api/v1/features")
public class FeatureController {
    private final FeatureFlags flags;

    public FeatureController(FeatureFlags flags) { this.flags = flags; }

    @GetMapping
    public Map<String, Object> features() { return flags.all(); }
}
