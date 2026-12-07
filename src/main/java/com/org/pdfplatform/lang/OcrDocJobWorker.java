package com.org.pdfplatform.lang;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.org.pdfplatform.jobs.JobProgress;
import com.org.pdfplatform.jobs.JobProgressWorker;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.function.Consumer;

/**
 * "Read these pages by picture" for a whole PDF in the background (job type OCR_DOC; RabbitMQ when it is on, the in-app queue otherwise).
 * The job file is  {"lang":"kan","pages":[3,5,9],"dpi":200}  +  a line break  +  the PDF bytes.
 * Pages are rendered one after the other (cheap) and read by the language service in parallel groups (the slow part), so replicas of that service share the work.
 * Finished pages are appended to the job's progress, so the page can show page 3 while page 9 is still being read.
 */
public class OcrDocJobWorker implements JobProgressWorker {

    private final LanguageGateway gateway;
    private final PageImages images;
    private final int parallel;
    private final ObjectMapper mapper = new ObjectMapper();

    public OcrDocJobWorker(LanguageGateway gateway, PageImages images, int parallel) {
        this.gateway = gateway;
        this.images = images;
        this.parallel = Math.max(1, parallel);
    }

    /** Header line + PDF bytes -> the single job file. */
    public static byte[] pack(String headerJson, byte[] pdf) {
        byte[] h = (headerJson.replace("\n", " ") + "\n").getBytes(java.nio.charset.StandardCharsets.UTF_8);
        byte[] all = new byte[h.length + pdf.length];
        System.arraycopy(h, 0, all, 0, h.length);
        System.arraycopy(pdf, 0, all, h.length, pdf.length);
        return all;
    }

    @Override
    public Object run(String fileName, byte[] data, Consumer<Object> progress) throws Exception {
        int nl = -1;
        for (int i = 0; i < Math.min(data.length, 100_000); i++) if (data[i] == '\n') { nl = i; break; }
        if (nl < 0) throw new LangServiceException("LANG_BAD_REQUEST", 400, "The OCR job file has no header", "Submit the job again.", null);
        JsonNode head = mapper.readTree(new String(data, 0, nl, java.nio.charset.StandardCharsets.UTF_8));
        byte[] pdf = java.util.Arrays.copyOfRange(data, nl + 1, data.length);
        String lang = head.path("lang").asText("kan+eng");
        int dpi = head.path("dpi").asInt(200);
        List<Integer> pages = new ArrayList<>();
        for (JsonNode p : head.path("pages")) pages.add(p.asInt());
        JobProgress jp = new JobProgress(pages.size());
        progress.accept(jp);
        try (ExecutorService pool = Executors.newVirtualThreadPerTaskExecutor()) {
            for (int i = 0; i < pages.size(); i += parallel) {
                List<Integer> group = pages.subList(i, Math.min(pages.size(), i + parallel));
                List<CompletableFuture<Map<String, Object>>> futures = new ArrayList<>();
                for (int page : group) {
                    byte[] png;
                    try { png = images.png(pdf, page - 1, dpi); }
                    catch (Exception e) { futures.add(CompletableFuture.completedFuture(failed(page, "OCR_BAD_PAGE", e.getMessage()))); continue; }
                    futures.add(CompletableFuture.supplyAsync(() -> read(page, png, lang), pool));
                }
                for (CompletableFuture<Map<String, Object>> f : futures) {
                    Map<String, Object> item = f.join();
                    jp.add(item, Boolean.TRUE.equals(item.get("ok")));
                }
            }
        }
        return jp;
    }

    private Map<String, Object> read(int page, byte[] png, String lang) {
        try {
            JsonNode r = gateway.ocr(png, lang, 3);
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("page", page);
            m.put("ok", true);
            m.put("text", r.path("text").asText(""));
            m.put("lang", r.path("lang").asText(lang));
            if (r.has("dictionaryHitRate")) m.put("dictionaryHitRate", r.get("dictionaryHitRate").asDouble());
            return m;
        } catch (LangServiceException e) {
            return failed(page, e.getCode(), e.getMessage());
        }
    }

    private static Map<String, Object> failed(int page, String code, String message) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("page", page);
        m.put("ok", false);
        m.put("code", code);
        m.put("error", message);
        return m;
    }
}
