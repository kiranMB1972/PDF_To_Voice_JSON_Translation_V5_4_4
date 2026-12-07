package com.org.studio.core;

import java.util.List;
import java.util.Set;

/** The language registry. 22 scheduled Indian languages + English + the world languages already used. "active" = what the runnable offers TODAY (11 + English); the rest are future switches (flip a flag, no new code). */
public final class Languages {
    public record Lang(String code, String name, boolean active) {}

    private static final Set<String> ACTIVE = Set.of("en", "kn", "ta", "te", "ml", "ur", "hi", "mr", "es", "fr", "ar", "fa");

    private static Lang l(String c, String n) { return new Lang(c, n, ACTIVE.contains(c)); }

    public static final List<Lang> ALL = List.of(
            l("en", "English"), l("kn", "Kannada"), l("ta", "Tamil"), l("te", "Telugu"), l("ml", "Malayalam"), l("ur", "Urdu"), l("hi", "Hindi"), l("mr", "Marathi"),
            l("es", "Spanish"), l("fr", "French"), l("ar", "Arabic"), l("fa", "Persian"),
            // the other scheduled Indian languages: ready as FUTURE (inactive) entries
            l("as", "Assamese"), l("bn", "Bengali"), l("brx", "Bodo"), l("doi", "Dogri"), l("gu", "Gujarati"), l("ks", "Kashmiri"), l("kok", "Konkani"),
            l("mai", "Maithili"), l("mni", "Manipuri"), l("ne", "Nepali"), l("or", "Odia"), l("pa", "Punjabi"), l("sa", "Sanskrit"), l("sat", "Santali"), l("sd", "Sindhi"));

    public static boolean known(String code) { return ALL.stream().anyMatch(x -> x.code().equals(code)); }
    public static boolean active(String code) { return ALL.stream().anyMatch(x -> x.code().equals(code) && x.active()); }
    private Languages() {}
}
