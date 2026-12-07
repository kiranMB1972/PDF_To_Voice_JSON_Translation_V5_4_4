package com.org.pdfplatform.coastal;

import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.Test;
import org.springframework.http.ResponseEntity;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class CoastalProxyControllerTest {

    @Test
    void forwardsGetAndPostToTheMicroserviceAndKeepsStatusAndBody() throws IOException {
        AtomicReference<String> seen = new AtomicReference<>();
        HttpServer s = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        s.createContext("/api/v1/coastal/languages", ex -> {
            byte[] b = "[{\"code\":\"tcy\"}]".getBytes(StandardCharsets.UTF_8);
            ex.sendResponseHeaders(200, b.length);
            ex.getResponseBody().write(b);
            ex.close();
        });
        s.createContext("/api/v1/coastal/translate", ex -> {
            seen.set(new String(ex.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            byte[] b = "{\"code\":\"COASTAL_NO_ENGINE\"}".getBytes(StandardCharsets.UTF_8);
            ex.sendResponseHeaders(503, b.length);
            ex.getResponseBody().write(b);
            ex.close();
        });
        s.start();
        try {
            CoastalProxyController c = new CoastalProxyController("http://127.0.0.1:" + s.getAddress().getPort() + "/api/v1/coastal/", 5000);
            ResponseEntity<String> l = c.languages().join();
            assertEquals(200, l.getStatusCode().value());
            assertEquals("[{\"code\":\"tcy\"}]", l.getBody());
            ResponseEntity<String> t = c.translate("{\"text\":\"\u0C95\",\"target\":\"tcy\"}").join();
            assertEquals(503, t.getStatusCode().value());
            assertEquals("{\"text\":\"\u0C95\",\"target\":\"tcy\"}", seen.get(), "the body arrives unchanged (UTF-8)");
        } finally {
            s.stop(0);
        }
    }

    @Test
    void aServiceThatIsNotRunningGivesAClearAnswerNotAnException() {
        CoastalProxyController c = new CoastalProxyController("http://127.0.0.1:9/api/v1/coastal", 1500);
        ResponseEntity<String> r = c.status().join();
        assertEquals(503, r.getStatusCode().value());
        assertTrue(r.getBody().contains("COASTAL_SERVICE_OFFLINE") && r.getBody().contains("userGuidance"), r.getBody());
    }
}
