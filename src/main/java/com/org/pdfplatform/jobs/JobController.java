package com.org.pdfplatform.jobs;

import com.org.pdfplatform.exception.ErrorCodeModel;
import com.org.pdfplatform.exception.ErrorGuide;
import com.org.pdfplatform.exception.RequestRejectedException;
import com.org.pdfplatform.exception.SchoolException;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.LinkedHashMap;
import java.util.Map;

/** Background analysis of big PDFs: POST returns a job id at once, the page polls GET /{id} until it is DONE or FAILED. */
@RestController
@RequestMapping("/api/v1/jobs")
public class JobController {

    private final JobService jobs;
    private final JobsProperties props;
    private final ObjectProvider<RabbitJobQueue> rabbit;

    public JobController(JobService jobs, JobsProperties props, ObjectProvider<RabbitJobQueue> rabbit) {
        this.jobs = jobs;
        this.props = props;
        this.rabbit = rabbit;
    }

    @PostMapping("/analyze")
    public ResponseEntity<Map<String, Object>> analyze(@RequestParam("file") MultipartFile file) throws IOException {
        if (file == null || file.isEmpty()) {
            throw new RequestRejectedException(ErrorCodeModel.MISSING_FILE, "No PDF was attached", "Choose a PDF file, then press Analyze.");
        }
        JobRecord r = jobs.submit(JobService.TYPE_ANALYZE_PDF, file.getOriginalFilename(), file.getBytes());
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("jobId", r.getId());
        m.put("status", r.getStatus().name());
        m.put("queue", r.getQueue());
        m.put("fileName", r.getFileName());
        return ResponseEntity.status(HttpStatus.ACCEPTED).body(m);
    }

    /**
     * V4.4.4.4.1 - LOAD THE PAGES THROUGH THE QUEUE (RabbitMQ when it is on, otherwise the in-app queue; no cloud key needed).
     * Progress item 1 = the first pages (stage "first"), item 2 = the whole document (stage "full"). The page polls GET /{id}?since=N.
     */
    @PostMapping("/load-pages")
    public ResponseEntity<Map<String, Object>> loadPages(@RequestParam("file") MultipartFile file) throws IOException {
        if (file == null || file.isEmpty()) {
            throw new RequestRejectedException(ErrorCodeModel.MISSING_FILE, "No PDF was attached", "Choose a PDF file, then press Analyze.");
        }
        JobRecord r = jobs.submit(JobService.TYPE_LOAD_PAGES, file.getOriginalFilename(), file.getBytes());
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("jobId", r.getId());
        m.put("status", r.getStatus().name());
        m.put("queue", r.getQueue());
        m.put("fileName", r.getFileName());
        return ResponseEntity.status(HttpStatus.ACCEPTED).body(m);
    }

    @GetMapping("/{id}")
    public Map<String, Object> status(@PathVariable String id, @RequestParam(name = "since", defaultValue = "0") int since) {
        JobRecord r = jobs.get(id);
        if (r == null) {
            throw new SchoolException(ErrorCodeModel.NOT_FOUND, 404, "That job is unknown or its result has expired",
                    "Press Analyze again - results are kept for a limited time.");
        }
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("jobId", r.getId());
        m.put("status", r.getStatus().name());
        m.put("queue", r.getQueue());
        m.put("fileName", r.getFileName());
        m.put("type", r.getType());
        Object partial = r.getStatus() == JobStatus.DONE ? r.getResult() : r.getProgress();
        if (partial instanceof JobProgress jp) {
            m.put("progress", jp.slice(since));                                     // only what the page has not seen yet
        }
        if (r.getStatus() == JobStatus.DONE) {
            if (!(partial instanceof JobProgress)) {
                m.put("result", r.getResult());
            }
        } else if (r.getStatus() == JobStatus.FAILED) {
            JobError e = r.getError();
            m.put("error", Map.of("code", e.code(), "message", String.valueOf(e.message()), "guidance", e.guidance() == null ? "" : e.guidance(),
                    "guide", e.code() != null && e.code().startsWith("CLOUD_")
                            ? com.org.pdfplatform.cloud.CloudApiController.guide(e.code(), e.message(), e.guidance())
                            : e.code() != null && (e.code().startsWith("LANG_") || e.code().startsWith("OCR_"))
                            ? com.org.pdfplatform.lang.LangGuide.of(e.code(), e.message(), e.guidance()) : ErrorGuide.forCode(e.code())));
        }
        return m;
    }

    /** For the page: when to use a background job, and whether RabbitMQ is on and reachable. */
    @GetMapping("/info")
    public Map<String, Object> info() {
        RabbitJobQueue q = rabbit.getIfAvailable();
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("asyncThresholdMb", props.getAsyncThresholdMb());
        m.put("rabbitmqEnabled", q != null);
        m.put("rabbitmqConnected", q != null && q.isReachable());
        m.put("queue", q == null ? "local" : q.getQueue());
        m.put("jobsKept", jobs.jobsKept());
        m.put("pageLoad", true);                                                    // V4.4.4.4.1: POST /load-pages is available
        return m;
    }
}
