package com.org.coastal.engine;

import java.io.IOException;
import java.util.Map;

/** The only door to the network. The real one (JdkHttpPort) uses java.net.http; tests use a fake that records the requests. */
public interface HttpPort {

    record Response(int status, String body) { }

    Response get(String url, Map<String, String> headers) throws IOException;

    Response postJson(String url, Map<String, String> headers, String json, int readTimeoutMs) throws IOException;
}
