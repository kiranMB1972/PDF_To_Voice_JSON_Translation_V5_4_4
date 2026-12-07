package com.org.pdfplatform.controller;

import com.org.pdfplatform.doc.DocumentFormat;
import com.org.pdfplatform.exception.ErrorCodeModel;
import com.org.pdfplatform.exception.RequestRejectedException;
import com.org.pdfplatform.exception.UploadTimeoutExceptionModel;
import com.org.pdfplatform.jobs.JobRecord;
import com.org.pdfplatform.jobs.JobService;
import com.org.pdfplatform.model.DocumentAnalysisModel;
import com.org.pdfplatform.pdf.PdfReaderModel;
import com.org.pdfplatform.service.DocumentIntelligenceService;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionException;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.Executor;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

/**
 * V4.4.4.5 - "the first 2 pages at once, the rest in the background".
 * ONE upload does both: (1) the first readable pages are read right now and sent back (a second or two even for a 100-page book), and
 * (2) the whole file is handed to the background job queue (RabbitMQ when it is on - otherwise the in-app queue) which reads every page
 * in parallel. The page shows and translates pages 1-2 at once and polls GET /api/v1/jobs/{jobId} for the rest.
 * Word / RTF / TXT files are read whole straight away (they are fast) and need no job.
 */
@RestController
@RequestMapping("/api/v1/documents")
public class QuickPreviewController {

    private final PdfReaderModel reader;
    private final DocumentIntelligenceService service;
    private final JobService jobs;
    private final Executor executor;
    private final int maxPages;
    private final long timeoutMs;

    public QuickPreviewController(PdfReaderModel reader, DocumentIntelligenceService service, JobService jobs,
                                  @Qualifier("pdfUploadExecutor") Executor executor,
                                  @Value("${pdf-voice.max-pages:1000}") int maxPages,
                                  @Value("${pdf-voice.preview-timeout-ms:60000}") long timeoutMs) {
        this.reader = reader;
        this.service = service;
        this.jobs = jobs;
        this.executor = executor;
        this.maxPages = maxPages;
        this.timeoutMs = timeoutMs;
    }

    @PostMapping("/preview")
    public Map<String, Object> preview(@RequestParam("file") MultipartFile file,
                                       @RequestParam(name = "pages", defaultValue = "2") int pages) throws IOException {
        if (file == null || file.isEmpty()) {
            throw new RequestRejectedException(ErrorCodeModel.MISSING_FILE, "No file was attached", "Choose a file, then press Analyze.");
        }
        byte[] bytes = file.getBytes();
        String name = file.getOriginalFilename() == null || file.getOriginalFilename().isBlank() ? "document.pdf" : file.getOriginalFilename();
        boolean pdf = DocumentFormat.detect(bytes, name) == DocumentFormat.PDF;
        int want = Math.max(1, Math.min(pages, 5));
        DocumentAnalysisModel doc = await(pdf
                ? CompletableFuture.supplyAsync(() -> reader.preview(bytes, name, maxPages, want, want + 10), executor)
                : CompletableFuture.supplyAsync(() -> service.analyze(bytes, name), executor), name);

        if (pdf && pictures != null) {
            pictures.store().put(doc.documentId(), bytes);              // V4.4.4.4.2: the Original panel shows the pages exactly as in the PDF
        }
        boolean complete = !pdf || doc.pages().stream().noneMatch(p -> !p.blocks().isEmpty() && "PENDING".equals(p.blocks().get(0).type()));
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("complete", complete);
        if (!complete) {
            JobRecord r = jobs.submit(JobService.TYPE_ANALYZE_PDF, name, bytes);         // the rest of the book: read in the background (RabbitMQ when on)
            m.put("jobId", r.getId());
            m.put("queue", r.getQueue());
        }
        m.put("document", doc);
        return m;
    }

    private com.org.pdfplatform.pageimage.PageImageController pictures;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    public void setPictures(com.org.pdfplatform.pageimage.PageImageController pictures) {
        this.pictures = pictures;
    }

    private DocumentAnalysisModel await(CompletableFuture<DocumentAnalysisModel> job, String name) {
        try {
            return job.orTimeout(timeoutMs, TimeUnit.MILLISECONDS).get();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new UploadTimeoutExceptionModel(timeoutMs, name);
        } catch (ExecutionException e) {
            Throwable cause = e.getCause();
            while (cause instanceof CompletionException && cause.getCause() != null) {
                cause = cause.getCause();
            }
            if (cause instanceof TimeoutException) {
                throw new UploadTimeoutExceptionModel(timeoutMs, name);
            }
            if (cause instanceof RuntimeException re) {
                throw re;
            }
            throw new IllegalStateException(cause);
        }
    }
}
