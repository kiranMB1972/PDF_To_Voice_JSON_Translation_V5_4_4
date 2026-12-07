package com.org.coastal.engine;

import com.org.coastal.core.CoastalException;
import com.org.coastal.core.MiniJson;

import java.io.IOException;
import java.util.Map;

/** Shared call + error mapping for the engines. */
final class Engines {

    private Engines() { }

    static Object postJson(HttpPort http, String engine, String url, Map<String, String> headers, Object body, int timeoutMs) {
        HttpPort.Response r;
        try {
            r = http.postJson(url, headers, MiniJson.write(body), timeoutMs);
        } catch (IOException e) {
            throw new CoastalException(CoastalException.UNREACHABLE, 503, engine + " could not be reached: " + e.getClass().getSimpleName(),
                    "Check the internet connection (or that the local service is running), then try again.", e);
        }
        return checked(engine, r);
    }

    static Object checked(String engine, HttpPort.Response r) {
        int s = r.status();
        if (s >= 200 && s < 300) {
            try {
                return MiniJson.parse(r.body());
            } catch (IllegalArgumentException e) {
                throw new CoastalException(CoastalException.ENGINE_ERROR, 502, engine + " sent an answer that is not JSON", "Try again in a moment.", e);
            }
        }
        String detail = snippet(r.body());
        if (s == 401 || s == 403) {
            throw new CoastalException(CoastalException.KEY_INVALID, 502, engine + " refused the key (HTTP " + s + ")", "Check the key in config/cloud-secret.properties. " + detail);
        }
        if (s == 429) {
            throw new CoastalException(CoastalException.RATE_LIMIT, 429, engine + " is busy or the quota is used up (HTTP 429)", "Wait a minute, or check the plan's quota. " + detail);
        }
        if (s >= 500) {
            throw new CoastalException(CoastalException.ENGINE_ERROR, 502, engine + " had a problem (HTTP " + s + ")", "Try again in a moment. " + detail);
        }
        throw new CoastalException(CoastalException.BAD_REQUEST, 400, engine + " did not accept the request (HTTP " + s + ")", detail);
    }

    static String snippet(String body) {
        if (body == null) {
            return "";
        }
        String s = body.replaceAll("\\s+", " ").strip();
        return s.length() > 200 ? s.substring(0, 200) + "..." : s;
    }

    static boolean blank(String s) { return s == null || s.isBlank(); }

    static boolean auto(String from) { return from == null || from.isBlank() || from.equalsIgnoreCase("auto"); }
}
