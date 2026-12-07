package com.org.cameljson;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;

class KeysTest {
    @Test
    void sameInputSameKeyOtherInputOtherKey() {
        String a = Keys.of("standard|translate", "en", "kn", "Hello children.");
        assertEquals(a, Keys.of("standard|translate", "EN", "KN", "Hello children."));
        assertEquals(64, a.length());
        assertNotEquals(a, Keys.of("standard|translate", "en", "ta", "Hello children."));
        assertNotEquals(a, Keys.of("standard|translate-ollama", "en", "kn", "Hello children."));
        assertNotEquals(a, Keys.of("standard|translate", "en", "kn", "Hello children!"));
    }
}
