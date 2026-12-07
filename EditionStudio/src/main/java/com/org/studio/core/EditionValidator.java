package com.org.studio.core;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;

/** Every rule that protects the client (and the admin) from a wrong edition. Returns ALL problems in plain words, so the form can show them at once. */
public final class EditionValidator {
    private static final Pattern SLUG = Pattern.compile("[a-z0-9][a-z0-9_-]{1,39}");

    public static List<String> check(EditionSpec s) {
        List<String> e = new ArrayList<>();
        if (s == null) return List.of("Nothing to check.");
        if (s.slug() == null || !SLUG.matcher(s.slug()).matches()) e.add("Edition id must be 2-40 letters/digits/-/_ (small letters), e.g. school-kollegal.");
        if (s.clientName() == null || s.clientName().isBlank()) e.add("Client name is required.");
        if (s.audiences() == null || s.audiences().isEmpty()) e.add("Choose at least one Audience mode.");
        else {
            for (String a : s.audiences()) if (!EditionSpec.AUDIENCES.contains(a)) e.add("Unknown Audience mode: " + a);
            if (s.defaultAudience() == null || !s.audiences().contains(s.defaultAudience())) e.add("The default Audience must be one of the chosen modes.");
            if (s.audiences().contains("adults") && s.forceFilter()) { /* allowed: adults offered but filter forced on for everyone else */ }
            if (s.audiences().contains("adults") && s.audiences().contains("students"))
                e.add("A build that offers Students AND Adults 18+ lets a child pick Adults. For a school choose Students only (the filter then stays on for good).");
        }
        if (s.styles() != null) for (String t : s.styles()) if (!EditionSpec.STYLES.contains(t)) e.add("Unknown narrator Style: " + t);
        if (s.defaultStyle() != null && !s.defaultStyle().isBlank() && s.styles() != null && !s.styles().isEmpty() && !s.styles().contains(s.defaultStyle()))
            e.add("The default Style must be one of the chosen Styles.");
        if (s.languages() == null || s.languages().isEmpty()) e.add("Choose at least one language.");
        else for (String c : s.languages()) {
            if (!Languages.known(c)) e.add("Unknown language: " + c);
            else if (!Languages.active(c)) e.add("Language '" + c + "' is a FUTURE language - not switched on yet.");
        }
        if (s.blockedWords() != null) for (String w : s.blockedWords()) if (w.contains("\n") || w.length() > 60) e.add("A blocked word must be one short line.");
        return e;
    }
    private EditionValidator() {}
}
