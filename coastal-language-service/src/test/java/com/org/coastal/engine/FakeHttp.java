package com.org.coastal.engine;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.function.Function;

/** Records every request and answers from a function (url, body) -> Response, or throws when the function returns null (network down). */
class FakeHttp implements HttpPort {
    record Call(String method, String url, Map<String, String> headers, String body) { }

    final List<Call> calls = new ArrayList<>();
    Function<Call, Response> answer;

    FakeHttp(Function<Call, Response> answer) { this.answer = answer; }

    @Override
    public Response get(String url, Map<String, String> headers) throws IOException { return handle(new Call("GET", url, headers, "")); }

    @Override
    public Response postJson(String url, Map<String, String> headers, String json, int readTimeoutMs) throws IOException { return handle(new Call("POST", url, headers, json)); }

    private Response handle(Call c) throws IOException {
        calls.add(c);
        Response r = answer.apply(c);
        if (r == null) {
            throw new IOException("connection refused");
        }
        return r;
    }

    static Response ok(String body) { return new Response(200, body); }
}
