/* Changes only for 'Translate JSON & speak', 'Translate all pages in background' buttons microservices */
package com.org.cameljson;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;

/** The cache key of one translated page: SHA-256 of variant | source | target | the page text. The same page, language pair and
 *  reader settings (accent + mode, sent by the browser as "variant") always give the same key; any other text gives another key. */
public final class Keys {
    private Keys() { }

    public static String of(String variant, String source, String target, String text) {
        String s = nz(variant) + '|' + nz(source).toLowerCase() + '|' + nz(target).toLowerCase() + '|' + nz(text);
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 is missing in this Java", e);
        }
    }

    static String nz(String s) { return s == null ? "" : s; }
}
