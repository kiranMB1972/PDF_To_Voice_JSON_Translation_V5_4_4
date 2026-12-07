package com.org.pdfplatform.langpack;

import com.org.pdfplatform.jobs.JobRecord;
import com.org.pdfplatform.jobs.JobService;
import com.org.pdfplatform.model.AppLanguage;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * V4.4.2 - language packs. GET lists the languages the page shows as chips; POST /warmup starts ONE background job (RabbitMQ when it is on)
 * that gets the server side of every language ready in parallel and answers at once with a job id - the page polls GET /api/v1/jobs/{id}?since=N
 * like for every other job. The models of Microsoft Edge's translator are downloaded by Edge itself (see js/lang-packs.js).
 */
@RestController
@RequestMapping("/api/v1/language-packs")
public class LanguagePackController {

    private final JobService jobs;

    public LanguagePackController(JobService jobs) {
        this.jobs = jobs;
    }

    @GetMapping
    public List<Map<String, Object>> list() {
        List<Map<String, Object>> out = new ArrayList<>();
        for (AppLanguage l : AppLanguage.values()) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("code", l.getCode());
            m.put("englishName", l.getEnglishName());
            m.put("nativeName", l.getNativeName());
            m.put("family", l.getFamily().name());
            out.add(m);
        }
        return out;
    }

    @PostMapping("/warmup")
    public ResponseEntity<Map<String, Object>> warmup() throws IOException {
        StringBuilder json = new StringBuilder("{\"langs\":[");
        int n = 0;
        for (AppLanguage l : AppLanguage.values()) {
            json.append(n++ == 0 ? "" : ",").append('"').append(l.getCode()).append('"');
        }
        json.append("]}");
        JobRecord r = jobs.submit(LanguagePackJobWorker.TYPE, "language-packs", json.toString().getBytes(StandardCharsets.UTF_8));
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("jobId", r.getId());
        m.put("status", r.getStatus().name());
        m.put("queue", r.getQueue());
        m.put("total", n);
        return ResponseEntity.accepted().body(m);
    }
}
