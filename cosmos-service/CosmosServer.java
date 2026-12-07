import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.function.Supplier;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * COSMOS SERVICE (V5.3.0) - the optional "pass time" server of the reader (far-sky wonders, live tutorials, comet panels).
 * <p>
 * INDEPENDENT: its own process and port (default 8106), JDK only (no Maven, no Spring, nothing to download). The reader (8089) and the Camel services never
 * wait for it; if it is not running the reader simply shows nothing of it.
 * CAMEL FRIENDLY: plain HTTP + JSON - GET /cosmos/health and GET /cosmos/api/manifest, CORS open - a Camel route calls it like any other service:
 *   from("timer:cosmos?period=60000").to("http://127.0.0.1:8106/cosmos/health")
 * ASYNC / NON-BLOCKING: the dispatcher thread only hands each request over (executor = Runnable::run, no work on it). Every request is answered by a
 * CompletableFuture chain on virtual threads (Java 21): supplyAsync -> thenCompose -> exceptionally -> thenAcceptAsync(send). File reads are cached as
 * futures (ConcurrentHashMap.computeIfAbsent), so ten parallel requests for one file read it once and nobody waits for anybody else.
 * Bound to 127.0.0.1 only. Content = the folder ui/ (css / js) and media/ (optional mp4 clips) next to this file.
 */
public final class CosmosServer {
    private static final ExecutorService VT = Executors.newVirtualThreadPerTaskExecutor();
    private static final Map<String, CompletableFuture<byte[]>> CACHE = new ConcurrentHashMap<>();
    private static Path ui, media;
    private static int port;
    private static String edition;

    public static void main(String[] args) throws IOException {
        Path home = Path.of(args.length > 0 ? args[0] : ".").toAbsolutePath().normalize();
        port = Integer.parseInt(System.getProperty("cosmos.port", args.length > 1 ? args[1] : "8106"));
        ui = home.resolve("ui"); media = home.resolve("media");
        edition = listExt().stream().anyMatch(n -> n.startsWith("ext-")) ? "private" : "school";
        HttpServer s = HttpServer.create(new InetSocketAddress(InetAddress.getByName("127.0.0.1"), port), 16);
        s.setExecutor(Runnable::run);
        s.createContext("/cosmos/health", ex -> async(ex, () -> json("{\"status\":\"UP\",\"service\":\"cosmos\",\"port\":" + port + ",\"edition\":\"" + edition + "\"}")));
        s.createContext("/cosmos/api/manifest", ex -> async(ex, CosmosServer::manifest));
        s.createContext("/cosmos/ui/", ex -> async(ex, () -> file(ui, ex.getRequestURI().getPath().substring("/cosmos/ui/".length()))));
        s.createContext("/cosmos/media/", ex -> async(ex, () -> file(media, ex.getRequestURI().getPath().substring("/cosmos/media/".length()))));
        s.start();
        System.out.println("Cosmos service (" + edition + ") on http://127.0.0.1:" + port + "/cosmos/health");
    }

    private record Reply(int code, String type, byte[] body) { }

    private static void async(HttpExchange ex, Supplier<CompletableFuture<Reply>> work) {
        String m = ex.getRequestMethod();
        CompletableFuture.supplyAsync(() -> m, VT)
            .thenCompose(x -> "GET".equals(x) || "HEAD".equals(x) || "OPTIONS".equals(x) ? work.get() : CompletableFuture.completedFuture(new Reply(405, "text/plain", new byte[0])))
            .exceptionally(t -> new Reply(500, "text/plain", "error".getBytes(StandardCharsets.UTF_8)))
            .thenAcceptAsync(r -> send(ex, r), VT);
    }

    private static void send(HttpExchange ex, Reply r) {
        try (ex) {
            var h = ex.getResponseHeaders();
            h.set("Content-Type", r.type); h.set("Access-Control-Allow-Origin", "*"); h.set("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");
            h.set("Cache-Control", r.code == 200 ? "public, max-age=300" : "no-store");
            boolean head = "HEAD".equals(ex.getRequestMethod()) || "OPTIONS".equals(ex.getRequestMethod());
            ex.sendResponseHeaders(r.code, head || r.body.length == 0 ? -1 : r.body.length);
            if (!head && r.body.length > 0) try (OutputStream o = ex.getResponseBody()) { o.write(r.body); }
        } catch (IOException ignored) { /* the browser went away */ }
    }

    private static CompletableFuture<Reply> json(String s) { return CompletableFuture.completedFuture(new Reply(200, "application/json; charset=utf-8", s.getBytes(StandardCharsets.UTF_8))); }

    private static List<String> listExt() {
        try (Stream<Path> st = Files.list(ui)) { return st.map(p -> p.getFileName().toString()).sorted().toList(); } catch (IOException e) { return List.of(); }
    }

    /** what the reader's loader injects: edition extensions (ext-*.css / ext-*.js - the private edition only) first, then cosmos.css / cosmos.js */
    private static CompletableFuture<Reply> manifest() {
        return CompletableFuture.supplyAsync(() -> {
            List<String> css = new ArrayList<>(), js = new ArrayList<>(), names = listExt();
            names.stream().filter(n -> n.startsWith("ext-") && n.endsWith(".css")).forEach(n -> css.add("/cosmos/ui/" + n));
            css.add("/cosmos/ui/cosmos.css");
            names.stream().filter(n -> n.startsWith("ext-") && n.endsWith(".js")).forEach(n -> js.add("/cosmos/ui/" + n));
            js.add("/cosmos/ui/cosmos.js");
            String body = "{\"service\":\"cosmos\",\"version\":\"5.3.0\",\"edition\":\"" + edition + "\",\"css\":" + arr(css) + ",\"js\":" + arr(js) + "}";
            return new Reply(200, "application/json; charset=utf-8", body.getBytes(StandardCharsets.UTF_8));
        }, VT);
    }

    private static String arr(List<String> l) { return l.stream().map(s -> "\"" + s + "\"").collect(Collectors.joining(",", "[", "]")); }

    private static CompletableFuture<Reply> file(Path root, String name) {
        Path p = root.resolve(name).normalize();
        if (name.isEmpty() || !p.startsWith(root) || !Files.isRegularFile(p)) return CompletableFuture.completedFuture(new Reply(404, "text/plain", new byte[0]));
        String key = p.toString();
        CompletableFuture<byte[]> f = CACHE.computeIfAbsent(key, k -> CompletableFuture.supplyAsync(() -> {
            try { return Files.readAllBytes(p); } catch (IOException e) { throw new RuntimeException(e); }
        }, VT));
        return f.thenApply(b -> new Reply(200, type(name), b)).exceptionally(t -> { CACHE.remove(key); return new Reply(404, "text/plain", new byte[0]); });
    }

    private static String type(String n) {
        String l = n.toLowerCase();
        return l.endsWith(".js") ? "application/javascript; charset=utf-8" : l.endsWith(".css") ? "text/css; charset=utf-8" : l.endsWith(".mp4") ? "video/mp4"
             : l.endsWith(".json") ? "application/json" : "application/octet-stream";
    }
}
