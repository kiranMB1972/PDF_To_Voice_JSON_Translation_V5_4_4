# Camel JSON services (V5.0.1)

A separate set of **Apache Camel** microservices, used **only** by the two buttons
**"Translate JSON & speak"** and **"Translate all pages in background"**. No other button or list of the application calls them.

| Service | Port | What it does |
|---|---|---|
| `camel-json-gateway` | 8098 | Entry point. Creates one job per button press, with the pages in the wanted order (the page on screen first), and collects the answers. Camel SEDA routes: `feed-job`, `feed-page`, `feed-store`. |
| `camel-json-translator` | 8099 | Translates pages through the language hub (`coastal-language-service`, 8097), several pages at once (`translate-page` route with N workers). Only used when the hub reports an engine that is set up. |
| `camel-json-cache` | 8101 | Keeps translated pages in memory (LRU, 6000 pages). Both buttons and every tab share it. Writing goes through the `cache-store` route. It is cleared when the service stops, which keeps the fresh-start rule. |
| `camel-json-common` | - | Shared code (cache key = SHA-256 of reader settings, language pair and page text, plus a small JSON/HTTP helper). It is a library, not a service. |

## How a press flows
1. The browser (`js/camel-feed.js`) posts the readable pages to `/api/v1/feed/jobs` on the main app (8089). `FeedProxyController` forwards the request to the gateway (8098).
2. The gateway looks up **every page at once** in the cache (a single call). Pages translated earlier come back in milliseconds and go straight into the reader, so the JSON and the voice no longer wait for them.
3. The remaining pages go one of two ways:
   - If the hub has an engine, the Camel translator handles them in parallel.
   - Otherwise they are marked `EDGE`, and the **free Microsoft Edge translator in the browser** translates them exactly as before. No engine is faked and no paid engine is switched on.
4. Pages that Edge finishes in the browser are sent back to the cache (`/api/v1/feed/cache`). The next press, or the other button, then gets them at once.

If these services are not running, the two buttons work exactly as before. The browser waits at most 0.6 s, and only once a minute.

## Build / run
* Build: `Build_all.bat` builds it automatically. By hand: `mvn -f camel-json-services/pom.xml -DskipTests clean package`. It needs Apache Camel 4.8 (LTS) from Maven Central and runs on the same Spring Boot 3.3.5 as the main app.
* Run: `Run_All.bat` starts it. The robot (DARCL) starts the three jars before the main app; they are marked optional (`?`) in `config/robot.properties`, so an edition without them starts as before. `Application_run.bat` also starts the built jars in their own windows.
* Memory: each service is capped at 160 to 192 MB (`jvm.opts.camel-json-*` in `config/robot.properties`).
* Check: `http://localhost:8089/api/v1/feed/status` shows all three services.

## V5.0.2 - three more services (each separate, each optional)

| Service | Port | Endpoint (service) | Door in the main application | Used by |
|---|---|---|---|---|
| camel-json-lane | 8102 | `/api/v1/lane/submit`, `/status` | the main app calls it itself (`LaneJobQueue`); it calls back `/api/v1/lane/run`, `/fallback` (loopback only) | the background job queue, big PDFs only |
| camel-json-doccache | 8103 | `/api/v1/doc/pages`, `/info`, `/status` | `/api/v1/doccache/**` | `js/camel-doccache.js` |
| camel-json-warmup | 8104 | `/api/v1/warmup/next`, `/report`, `/status` | `/api/v1/warmup/**` | `js/camel-warmup.js` |

Debugging: open `http://localhost:810x/api/v1/<lane|doc|warmup>/status` of the service. Camel routes: lane `lane-run`; doc cache `doc-store`; warm-up `warm-probe` (timer) and `warm-report`.
