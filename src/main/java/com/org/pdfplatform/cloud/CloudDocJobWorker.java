package com.org.pdfplatform.cloud;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.org.pdfplatform.jobs.JobProgress;
import com.org.pdfplatform.jobs.JobProgressWorker;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Consumer;

/**
 * Translates a whole document in the background (job type TRANSLATE_DOC; carried by RabbitMQ when it is on, by the in-app queue otherwise).
 * Pages go to the cloud engine in groups of {@code maxParallel}; every group is translated in parallel by the pipeline and its finished pages
 * are appended to the job's {@link JobProgress}, which the page polls (?since=N) - so reading can start on page 1 while page 400 is still being done.
 */
public class CloudDocJobWorker implements JobProgressWorker {

    /** One page of the job file. */
    public record Page(int page, String text) { }

    /** The job file (JSON): what to translate, into what, with which engine. */
    public record Payload(String engine, String target, String source, List<Page> pages) { }

    private final CloudPipeline pipeline;
    private final ObjectMapper mapper = new ObjectMapper();

    public CloudDocJobWorker(CloudPipeline pipeline) {
        this.pipeline = pipeline;
    }

    @Override
    public Object run(String fileName, byte[] data, Consumer<Object> progress) throws Exception {
        Payload in = mapper.readValue(data, Payload.class);
        List<Page> all = in.pages() == null ? List.of() : in.pages();
        JobProgress jp = new JobProgress(all.size());
        progress.accept(jp);                                     // visible to the page from the first poll on
        String source = in.source() == null || in.source().isBlank() ? null : in.source();
        int group = Math.max(1, pipeline.maxParallel());
        for (int i = 0; i < all.size(); i += group) {
            List<CloudPipeline.PageIn> slice = all.subList(i, Math.min(all.size(), i + group)).stream()
                    .map(p -> new CloudPipeline.PageIn(p.page(), p.text())).toList();
            for (CloudPipeline.PageOut o : pipeline.translatePagesAsync(in.engine(), in.target(), source, slice).join()) {
                Map<String, Object> item = new LinkedHashMap<>();
                item.put("page", o.page());
                item.put("ok", o.ok());
                if (o.ok()) {
                    item.put("translation", o.translation());
                } else {
                    item.put("code", o.code());
                    item.put("error", o.message());
                    item.put("userGuidance", o.guidance());
                }
                jp.add(item, o.ok());
            }
        }
        return jp;                                               // DONE: the controller serves it through the same ?since slices
    }
}
