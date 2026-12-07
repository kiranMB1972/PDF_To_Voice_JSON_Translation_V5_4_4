package com.org.pdfplatform.school.web;

import com.org.pdfplatform.features.FeatureFlags;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/** V5.0.1 - NEW. The admin's switches (Admin screen of the School panel). /school/api/admin/** is admin-only with the CSRF token (SchoolAuthInterceptor). */
@RestController
@RequestMapping("/school/api/admin/features")
public class SchoolFeatureApi {
    private final FeatureFlags flags;

    public SchoolFeatureApi(FeatureFlags flags) { this.flags = flags; }

    @GetMapping
    public Map<String, Object> get() { return flags.all(); }

    /** {"deepFemaleAdults": true | false} */
    @PutMapping
    public Map<String, Object> put(@RequestBody Map<String, Object> body) {
        Object v = body.get("deepFemaleAdults");
        if (v != null) flags.setDeepFemaleAdults(Boolean.parseBoolean(v.toString()));
        Object c = body.get("cosmosEnabled");   // V5.3.0
        if (c != null) flags.setCosmosEnabled(Boolean.parseBoolean(c.toString()));
        return flags.all();
    }
}
