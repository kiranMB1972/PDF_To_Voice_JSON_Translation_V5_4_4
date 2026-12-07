package com.org.pdfplatform.jobs;

import com.org.pdfplatform.model.DocumentAnalysisModel;
import com.org.pdfplatform.service.DocumentIntelligenceService;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.function.Consumer;

/**
 * V4.4.4.4.1 - job type LOAD_PAGES (runs on RabbitMQ when it is on, otherwise on the in-app queue; needs no cloud key).
 * Step 1: only the first {@code firstPages} pages are read and published as progress item {stage:"first", doc} - the page shows and translates them at once.
 * Step 2: the whole document is read and published as {stage:"full", doc}; the page merges it in (same documentId on the page, so nothing is lost).
 * A Word / RTF / TXT file (or a PDF with no more pages than firstPages) is published once, as "full".
 */
public final class PageLoadJobWorker implements JobProgressWorker {

    private final DocumentIntelligenceService docs;
    private final int firstPages;

    public PageLoadJobWorker(DocumentIntelligenceService docs, int firstPages) {
        this.docs = docs;
        this.firstPages = Math.max(1, firstPages);
    }

    @Override
    public Object run(String fileName, byte[] data, Consumer<Object> progress) {
        JobProgress p = new JobProgress(2);
        DocumentAnalysisModel first = docs.analyzeFirst(data, fileName, firstPages);
        if (first.pages().size() >= first.totalPages()) {
            p.add(item("full", first), true);
            progress.accept(p);
            return p;
        }
        p.add(item("first", first), true);
        progress.accept(p);
        DocumentAnalysisModel full = docs.analyze(data, fileName);
        p.add(item("full", full), true);
        progress.accept(p);
        return p;
    }

    private static Map<String, Object> item(String stage, DocumentAnalysisModel doc) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("stage", stage);
        m.put("doc", doc);
        return m;
    }
}
