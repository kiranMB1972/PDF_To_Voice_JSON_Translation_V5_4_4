package com.org.studio.store;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "builds")
public class BuildEntity {
    public enum Status { QUEUED, RUNNING, DONE, FAILED }
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    @Column(nullable = false, length = 40) private String editionSlug;
    @Enumerated(EnumType.STRING) private Status status = Status.QUEUED;
    @Column(length = 1000) private String message;
    @Column(length = 300) private String zipFile;
    private Instant createdAt = Instant.now();
    private Instant finishedAt;
    /** optimistic lock: when two Studio copies pick the same build, only ONE wins the RUNNING claim. */
    @Version private Long version;

    public BuildEntity() {}
    public BuildEntity(String slug) { this.editionSlug = slug; }
    public void running() { status = Status.RUNNING; message = "Building..."; }
    public void done(String zip) { status = Status.DONE; zipFile = zip; message = "Ready"; finishedAt = Instant.now(); }
    public void failed(String why) { status = Status.FAILED; message = why == null ? "Failed" : (why.length() > 900 ? why.substring(0, 900) : why); finishedAt = Instant.now(); }
    public Long getId() { return id; } public String getEditionSlug() { return editionSlug; } public Status getStatus() { return status; }
    public String getMessage() { return message; } public String getZipFile() { return zipFile; } public Instant getCreatedAt() { return createdAt; } public Instant getFinishedAt() { return finishedAt; }
}
