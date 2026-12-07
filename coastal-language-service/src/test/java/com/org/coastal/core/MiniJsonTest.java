package com.org.coastal.core;

import org.junit.jupiter.api.Test;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class MiniJsonTest {

    @Test
    void writesAndReadsBack() {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("text", "line1\nline2 \"q\" \u0C95");
        m.put("n", 3);
        m.put("d", 0.25);
        m.put("ok", true);
        m.put("list", List.of("a", 1));
        Object back = MiniJson.parse(MiniJson.write(m));
        assertEquals("line1\nline2 \"q\" \u0C95", MiniJson.text(back, "text"));
        assertEquals(3L, MiniJson.get(back, "n"));
        assertEquals(0.25, MiniJson.get(back, "d"));
        assertEquals(Boolean.TRUE, MiniJson.get(back, "ok"));
        assertEquals("a", MiniJson.text(back, "list", "0"));
    }

    @Test
    void readsUnicodeEscapesAndNestedPaths() {
        Object j = MiniJson.parse("{\"data\":{\"translations\":[{\"translatedText\":\"\\u0c95\\u0ca8\"}]}}");
        assertEquals("\u0C95\u0CA8", MiniJson.text(j, "data", "translations", "0", "translatedText"));
        assertEquals(null, MiniJson.get(j, "data", "nothing", "0"));
    }

    @Test
    void badJsonIsRejected() {
        assertThrows(IllegalArgumentException.class, () -> MiniJson.parse("{\"a\":"));
        assertThrows(IllegalArgumentException.class, () -> MiniJson.parse("not json"));
    }
}
