package com.org.pdfplatform.edition;

import com.org.pdfplatform.pdf.FamilyFilter;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.nio.file.Path;
import java.util.Arrays;
import java.util.List;

/**
 * V4.4.4.4.2 - THE EDITION. One application, many runnable builds: the admin gives each client's JAR its own config\application.properties (see Make_Edition.bat)
 * and nothing else changes. app.edition.audiences decides which Audience modes the page offers; an edition WITHOUT "adults" always filters pages on the server
 * (a child cannot switch it off or fake an age). app.edition.styles limits the narrator Styles the page lists (empty = all).
 */
@Component
public class EditionConfig {

    private final String name;
    private final List<String> audiences;
    private final String defaultAudience;
    private final boolean forceFilter;
    private final List<String> styles;
    private final String defaultStyle;
    private final FamilyFilter filter;

    public EditionConfig(@Value("${app.edition.name:general}") String name,
                         @Value("${app.edition.audiences:students,elders,youth}") String audiences,          /* V5.2.2 SCHOOL EDITION: default was students,elders,youth,adults */
                         @Value("${app.edition.default-audience:students}") String defaultAudience,
                         @Value("${app.edition.force-filter:false}") boolean forceFilter,
                         @Value("${app.edition.styles:}") String styles,
                         @Value("${app.edition.default-style:}") String defaultStyle,
                         @Value("${app.edition.blocked-words-file:config/blocked-words.txt}") String wordsFile) {
        this.name = name;
        this.audiences = split(audiences).stream().filter(a -> !"adults".equals(a)).toList();   /* V5.2.2 SCHOOL EDITION: the private-edition mode can never be switched on, even by editing the properties - was: split(audiences) */
        this.defaultAudience = this.audiences.contains(defaultAudience) ? defaultAudience : (this.audiences.isEmpty() ? "students" : this.audiences.get(0));
        this.forceFilter = forceFilter || !this.audiences.contains("adults");     // no Adults mode in the edition = the filter is ALWAYS on
        this.styles = split(styles);
        this.defaultStyle = defaultStyle == null ? "" : defaultStyle.strip();
        this.filter = FamilyFilter.fromFile(Path.of(wordsFile));
    }

    private static List<String> split(String s) {
        return s == null ? List.of() : Arrays.stream(s.split(",")).map(String::strip).filter(x -> !x.isEmpty()).toList();
    }

    public String name() { return name; }
    public List<String> audiences() { return audiences; }
    public String defaultAudience() { return defaultAudience; }
    public boolean forceFilter() { return forceFilter; }
    public List<String> styles() { return styles; }
    public String defaultStyle() { return defaultStyle; }
    public FamilyFilter filter() { return filter; }
}
