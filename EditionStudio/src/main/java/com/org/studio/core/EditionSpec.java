package com.org.studio.core;

import java.util.List;

/** What the admin decides for one client. Pure data; validated by {@link EditionValidator}. */
public record EditionSpec(String slug, String clientName, List<String> audiences, String defaultAudience, boolean forceFilter,
                          List<String> styles, String defaultStyle, List<String> languages, List<String> blockedWords) {
    public static final List<String> AUDIENCES = List.of("students", "elders", "youth");   /* V5.2.2 SCHOOL EDITION: was List.of("students", "elders", "youth", "adults") */
    public static final List<String> STYLES = List.of("warm", "warmer", "deep1", "deep2", "bedtime", "lullaby", "mother", "storyteller", "leader", "clearloud", "nila");
}
