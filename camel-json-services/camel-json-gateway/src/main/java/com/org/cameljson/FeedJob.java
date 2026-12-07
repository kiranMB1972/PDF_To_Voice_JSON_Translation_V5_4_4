/* Changes only for 'Translate JSON & speak', 'Translate all pages in background' buttons microservices */
package com.org.cameljson;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.UUID;

/** One press of a JSON button: the pages in the order they are wanted (page on screen first), and each page's answer as it settles.
 *  Status of a page: PENDING -> CACHED (from the cache) | HUB (translated by the language hub) | EDGE (the browser's Edge translator does it). */
public class FeedJob {
    public static final class Item {
        final int page; final String key; final String text;
        volatile String status = "PENDING", translation = "", engine = "";
        Item(int page, String key, String text) { this.page = page; this.key = key; this.text = text; }
        public int page() { return page; }
        public String key() { return key; }
        public String text() { return text; }
        public String status() { return status; }
        public String translation() { return translation; }
        public String engine() { return engine; }
    }

    private final String id = UUID.randomUUID().toString();
    private final String source, target, variant, button;
    private final long createdAt = System.currentTimeMillis();
    private final List<Item> items = new ArrayList<>();
    private final List<Item> settled = Collections.synchronizedList(new ArrayList<>());
    private volatile boolean cancelled;

    public FeedJob(String source, String target, String variant, String button) {
        this.source = source; this.target = target; this.variant = variant; this.button = button;
    }

    public void add(int page, String text) { items.add(new Item(page, Keys.of(variant, source, target, text), text)); }

    /** settles a page once (a second answer for the same page is ignored) */
    public boolean settle(Item it, String status, String translation, String engine) {
        synchronized (it) {
            if (!"PENDING".equals(it.status)) return false;
            it.translation = translation == null ? "" : translation; it.engine = engine == null ? "" : engine; it.status = status;
        }
        settled.add(it);
        return true;
    }

    public List<Item> settledFrom(int since) {
        synchronized (settled) { return since >= settled.size() ? List.of() : new ArrayList<>(settled.subList(Math.max(0, since), settled.size())); }
    }

    public int settledCount() { return settled.size(); }
    public boolean done() { return settled.size() >= items.size(); }
    public String id() { return id; }
    public String source() { return source; }
    public String target() { return target; }
    public String variant() { return variant; }
    public String button() { return button; }
    public long createdAt() { return createdAt; }
    public List<Item> items() { return items; }
    public boolean cancelled() { return cancelled; }
    public void cancel() { cancelled = true; }
}
