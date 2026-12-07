package com.org.pdfplatform.pagecache;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.DisposableBean;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.nio.file.Paths;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * V4.4.4.3 update - the page cache on the hard drive (see {@link PageCacheStore}).
 *
 * <pre>
 * GET    /api/v1/page-cache/{bucket}          every page already translated for this document + language (ONE call per document)
 * PUT    /api/v1/page-cache/{bucket}/{page}   keeps one translated page  {text, same, engine}
 * GET    /api/v1/page-cache                   how much is kept, and where
 * DELETE /api/v1/page-cache                   empties it now
 * </pre>
 * The folder ({@code app.page-cache-dir}, default {@code ./language-models/page-cache}) is emptied when the application starts and
 * when it stops; Stop_Application.bat removes it too, because it ends the Java program without a normal shutdown.
 */
@RestController
@RequestMapping("/api/v1/page-cache")
public class PageCacheController implements DisposableBean {

    private static final Logger log = LoggerFactory.getLogger(PageCacheController.class);

    private final PageCacheStore store;

    public PageCacheController(@Value("${app.page-cache-dir:./language-models/page-cache}") String dir,
                               @Value("${app.page-cache-max-mb:512}") long maxMb,
                               @Value("${cloud.max-text-chars:60000}") int maxTextChars) {
        this.store = new PageCacheStore(Paths.get(dir), maxMb * 1024 * 1024, Math.max(maxTextChars, 60000) * 4);
        int left = store.clear();                       // what a forced stop left behind
        log.info("Page cache on this PC: {} (emptied at start{} and at stop)", store.folder(), left > 0 ? ", " + left + " old pages removed" : "");
    }

    @GetMapping("/{bucket}")
    public Map<String, Object> pages(@PathVariable("bucket") String bucket) {
        Map<String, Object> pages = new LinkedHashMap<>();
        store.all(bucket).forEach((no, p) -> {
            Map<String, Object> one = new LinkedHashMap<>();
            one.put("text", p.text());
            one.put("same", p.same());
            one.put("engine", p.engine());
            pages.put(String.valueOf(no), one);
        });
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("pages", pages);
        return out;
    }

    @PutMapping("/{bucket}/{page}")
    public ResponseEntity<Map<String, Object>> keep(@PathVariable("bucket") String bucket, @PathVariable("page") int page, @RequestBody Map<String, Object> body) {
        Object text = body.get("text");
        boolean kept = text instanceof String s
                && store.put(bucket, page, new PageCacheStore.Page(s, Boolean.TRUE.equals(body.get("same")), String.valueOf(body.getOrDefault("engine", ""))));
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("kept", kept);
        return ResponseEntity.ok(out);                  // "not kept" is not an error: the page is translated again next time
    }

    @GetMapping
    public Map<String, Object> status() {
        return store.status();
    }

    @DeleteMapping
    public Map<String, Object> clear() {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("removedPages", store.clear());
        return out;
    }

    /** Normal shutdown (Ctrl+C, IDE stop, Render / Docker stop). */
    @Override
    public void destroy() {
        int n = store.clear();
        log.info("Page cache emptied at stop ({} pages).", n);
    }
}
