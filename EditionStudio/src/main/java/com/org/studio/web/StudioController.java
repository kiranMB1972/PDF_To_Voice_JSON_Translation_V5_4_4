package com.org.studio.web;

import com.org.studio.core.*;
import com.org.studio.jobs.BuildDispatcher;
import com.org.studio.jobs.BuildService;
import com.org.studio.store.*;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.*;

@RestController
@RequestMapping("/api/studio")
public class StudioController {
    public record EditionForm(String slug, String clientName, String contactEmail, String contactPhone, List<String> audiences, String defaultAudience,
                              boolean forceFilter, List<String> styles, String defaultStyle, List<String> languages, String blockedWords) {
        EditionSpec spec() {
            return new EditionSpec(slug == null ? null : slug.strip().toLowerCase(Locale.ROOT), clientName, nz(audiences), defaultAudience, forceFilter, nz(styles), defaultStyle, nz(languages),
                    EditionEntity.split(blockedWords, "\\R"));
        }
        private static List<String> nz(List<String> l) { return l == null ? List.of() : l; }
    }

    private final EditionRepository editions;
    private final BuildRepository builds;
    private final BuildDispatcher dispatcher;
    private final BuildService buildService;

    public StudioController(EditionRepository editions, BuildRepository builds, BuildDispatcher dispatcher, BuildService buildService) {
        this.editions = editions; this.builds = builds; this.dispatcher = dispatcher; this.buildService = buildService;
    }

    /** Everything the form needs: choices, languages (active + future) and whether the template folder is ready. */
    @GetMapping("/meta")
    public Map<String, Object> meta() {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("audiences", EditionSpec.AUDIENCES);
        m.put("styles", EditionSpec.STYLES);
        m.put("languages", Languages.ALL);
        m.put("templateMissing", EditionPackager.missing(buildService.template()));
        m.put("templateDir", buildService.template().toAbsolutePath().normalize().toString());
        return m;
    }

    @GetMapping("/editions")
    public List<EditionEntity> list() { return editions.findAll(); }

    @PostMapping("/editions/validate")
    public Map<String, Object> validate(@RequestBody EditionForm f) {
        List<String> p = EditionValidator.check(f.spec());
        return Map.of("ok", p.isEmpty(), "problems", p);
    }

    @PostMapping("/editions")
    public ResponseEntity<?> save(@RequestBody EditionForm f) {
        EditionSpec s = f.spec();
        List<String> p = EditionValidator.check(s);
        if (!p.isEmpty()) return ResponseEntity.status(HttpStatus.UNPROCESSABLE_ENTITY).body(Map.of("ok", false, "problems", p));
        EditionEntity e = editions.findBySlug(s.slug()).orElseGet(EditionEntity::new);
        e.apply(s, f.contactEmail(), f.contactPhone());
        return ResponseEntity.ok(editions.save(e));
    }

    @DeleteMapping("/editions/{slug}")
    public ResponseEntity<?> delete(@PathVariable String slug) {
        return editions.findBySlug(slug).map(e -> { editions.delete(e); return ResponseEntity.ok(Map.of("ok", true)); })
                .orElse(ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("ok", false)));
    }

    @PostMapping("/editions/{slug}/builds")
    public ResponseEntity<?> build(@PathVariable String slug) {
        if (editions.findBySlug(slug).isEmpty()) return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "No such edition."));
        List<String> miss = EditionPackager.missing(buildService.template());
        if (!miss.isEmpty()) return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", "Template folder is missing: " + String.join(", ", miss)));
        BuildEntity b = builds.save(new BuildEntity(slug));
        dispatcher.dispatch(b.getId());
        return ResponseEntity.accepted().body(b);
    }

    @GetMapping("/builds")
    public List<BuildEntity> builds() { return builds.findTop50ByOrderByIdDesc(); }

    @GetMapping("/builds/{id}")
    public ResponseEntity<BuildEntity> one(@PathVariable long id) { return builds.findById(id).map(ResponseEntity::ok).orElse(ResponseEntity.notFound().build()); }

    @GetMapping("/builds/{id}/download")
    public ResponseEntity<Resource> download(@PathVariable long id) {
        BuildEntity b = builds.findById(id).orElse(null);
        if (b == null || b.getStatus() != BuildEntity.Status.DONE || b.getZipFile() == null) return ResponseEntity.notFound().build();
        Path f = buildService.output().resolve(b.getZipFile()).normalize();
        if (!f.startsWith(buildService.output().normalize()) || !Files.isRegularFile(f)) return ResponseEntity.notFound().build();
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_OCTET_STREAM)
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + f.getFileName() + "\"").body(new FileSystemResource(f));
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<Map<String, Object>> oops(Exception e) {
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(Map.of("error", "Something went wrong: " + e.getClass().getSimpleName()));
    }
}
