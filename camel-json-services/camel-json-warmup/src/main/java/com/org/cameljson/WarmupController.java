/* V5.0.2 - NEW separate Camel microservice: the model warm-up scheduler. */
package com.org.cameljson;

import org.apache.camel.ProducerTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/warmup")
public class WarmupController {
    private final WarmPlanner planner;
    private final SystemProbe probe;
    private final ProducerTemplate producer;

    public WarmupController(WarmPlanner planner, SystemProbe probe, ProducerTemplate producer) { this.planner = planner; this.probe = probe; this.producer = producer; }

    /** {"ready": ["hi"], "loaded": ["kn"], "recent": ["ta","kn"], "busy": false} -> {"action":"load","lang":"hi"} or {"action":"wait","reason":"busy","afterMs":5000} */
    @PostMapping("/next")
    public Map<String, Object> next(@RequestBody Map<String, Object> req) {
        return planner.next(list(req.get("ready")), list(req.get("loaded")), list(req.get("recent")), Boolean.TRUE.equals(req.get("busy")), probe.last());
    }

    /** {"lang": "hi", "ok": true} - queued (Camel SEDA) and answered at once */
    @PostMapping("/report")
    public Map<String, Object> report(@RequestBody Map<String, Object> req) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("lang", req.get("lang") == null ? "" : req.get("lang").toString());
        m.put("ok", Boolean.TRUE.equals(req.get("ok")));
        producer.sendBody(WarmRoutes.REPORT, m);
        return Map.of("accepted", true);
    }

    @GetMapping("/status")
    public Map<String, Object> status() {
        Map<String, Object> m = new LinkedHashMap<>(planner.status());
        SystemProbe.Snapshot s = probe.last();
        m.put("cpu", s.cpu() < 0 ? null : Math.round(s.cpu() * 100) / 100.0);
        m.put("freeMb", s.freeMb() < 0 ? null : s.freeMb());
        m.put("darcl", s.darclOn());
        m.put("service", "camel-json-warmup");
        m.put("status", "UP");
        return m;
    }

    private static List<String> list(Object o) {
        List<String> out = new ArrayList<>();
        if (o instanceof Iterable<?> it) for (Object x : it) if (x != null && x.toString().matches("[a-z]{2,3}(-[A-Za-z]{2,4})?")) out.add(x.toString());
        return out;
    }
}
