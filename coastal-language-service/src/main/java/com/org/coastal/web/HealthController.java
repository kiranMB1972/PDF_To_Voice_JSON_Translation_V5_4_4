package com.org.coastal.web;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/** /actuator/health - the address Kong's active health check asks (no actuator library needed). */
@RestController
public class HealthController {

    @GetMapping("/actuator/health")
    public Map<String, String> health() { return Map.of("status", "UP"); }
}
