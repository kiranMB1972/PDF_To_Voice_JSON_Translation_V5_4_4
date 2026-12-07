package com.org.studio.store;

import com.org.studio.core.EditionSpec;
import jakarta.persistence.*;

import java.time.Instant;
import java.util.Arrays;
import java.util.List;

@Entity
@Table(name = "editions", uniqueConstraints = @UniqueConstraint(columnNames = "slug"))
public class EditionEntity {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    @Column(nullable = false, length = 40) private String slug;
    @Column(nullable = false, length = 200) private String clientName;
    @Column(length = 200) private String contactEmail;
    @Column(length = 30) private String contactPhone;
    @Column(length = 200) private String audiences;
    @Column(length = 30) private String defaultAudience;
    private boolean forceFilter;
    @Column(length = 300) private String styles;
    @Column(length = 30) private String defaultStyle;
    @Column(length = 400) private String languages;
    @Lob @Column(columnDefinition = "TEXT") private String blockedWords;
    private Instant createdAt = Instant.now();
    private Instant updatedAt = Instant.now();

    public static List<String> split(String s, String sep) {
        return s == null || s.isBlank() ? List.of() : Arrays.stream(s.split(sep)).map(String::strip).filter(x -> !x.isEmpty()).toList();
    }
    public EditionSpec toSpec() {
        return new EditionSpec(slug, clientName, split(audiences, ","), defaultAudience, forceFilter, split(styles, ","), defaultStyle, split(languages, ","), split(blockedWords, "\\R"));
    }
    public void apply(EditionSpec s, String email, String phone) {
        slug = s.slug(); clientName = s.clientName(); contactEmail = email; contactPhone = phone;
        audiences = String.join(",", s.audiences()); defaultAudience = s.defaultAudience(); forceFilter = s.forceFilter();
        styles = String.join(",", s.styles() == null ? List.of() : s.styles()); defaultStyle = s.defaultStyle();
        languages = String.join(",", s.languages()); blockedWords = String.join("\n", s.blockedWords() == null ? List.of() : s.blockedWords());
        updatedAt = Instant.now();
    }
    public Long getId() { return id; } public String getSlug() { return slug; } public String getClientName() { return clientName; }
    public String getContactEmail() { return contactEmail; } public String getContactPhone() { return contactPhone; }
    public String getAudiences() { return audiences; } public String getDefaultAudience() { return defaultAudience; } public boolean isForceFilter() { return forceFilter; }
    public String getStyles() { return styles; } public String getDefaultStyle() { return defaultStyle; } public String getLanguages() { return languages; }
    public String getBlockedWords() { return blockedWords; } public Instant getCreatedAt() { return createdAt; } public Instant getUpdatedAt() { return updatedAt; }
}
