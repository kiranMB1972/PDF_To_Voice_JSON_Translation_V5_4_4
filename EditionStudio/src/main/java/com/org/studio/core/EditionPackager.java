package com.org.studio.core;

import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Stream;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

/**
 * Builds the client ZIP from the "template" folder (the 4 JARs + Application_run.bat + Stop files made by Build_all.bat/Make_Edition.bat of the main project)
 * plus the generated config. The ZIP has ONE main folder at its root. Writes to a temp file first, then moves it (never a half-written ZIP).
 */
public final class EditionPackager {
    public static final List<String> REQUIRED = List.of("pdf-voice.jar", "games-service.jar", "coastal-language-service.jar", "language-service.jar", "Application_run.bat", "Prepare_Prerequisites.ps1", "robot.jar");

    private static final String DEFAULT_PREREQ = "java.required=21\ninstall.build-tools=false\nnode.version=20.18.0\nmaven.version=3.9.9\nedge.min.version=143\nupdate.edge=true\n";

    public static List<String> missing(Path template) {
        List<String> m = new ArrayList<>();
        for (String f : REQUIRED) if (!Files.isRegularFile(template.resolve(f))) m.add(f);
        return m;
    }

    /** @return the ZIP path */
    public static Path build(EditionSpec spec, Path template, Path outDir) throws IOException {
        List<String> problems = EditionValidator.check(spec);
        if (!problems.isEmpty()) throw new IllegalArgumentException(String.join(" | ", problems));
        List<String> miss = missing(template);
        if (!miss.isEmpty()) throw new IOException("The template folder is missing: " + String.join(", ", miss) + " (run Build_all.bat and Make_Edition.bat general in the main project, then point studio.template-dir to dist\\PDF_Voice_general).");
        Files.createDirectories(outDir);
        String root = "PDF_Voice_" + spec.slug();
        Path zip = outDir.resolve(root + ".zip");
        Path tmp = Files.createTempFile(outDir, root, ".part");
        try (OutputStream os = Files.newOutputStream(tmp); ZipOutputStream z = new ZipOutputStream(os, StandardCharsets.UTF_8)) {
            try (Stream<Path> files = Files.walk(template)) {
                for (Path p : (Iterable<Path>) files.filter(Files::isRegularFile)::iterator) {
                    String rel = template.relativize(p).toString().replace('\\', '/');
                    if (skip(rel)) continue;
                    try { put(z, root + "/" + rel, Files.readAllBytes(p)); }
                    catch (IOException locked) {                                   // Windows: a file held open by a running program ("another process has locked a portion of the file")
                        if (REQUIRED.contains(rel)) throw new IOException("The file " + rel + " is in use by another program. Stop the running application (Run_All.bat stop) and build again.", locked);
                        /* anything else is not needed by a client: left out */
                    }
                }
            }
            put(z, root + "/config/application.properties", PropertiesWriter.applicationProperties(spec).getBytes(StandardCharsets.UTF_8));
            Path pre = template.resolve("config/prerequisites.properties");
            put(z, root + "/config/prerequisites.properties", Files.isRegularFile(pre) ? Files.readAllBytes(pre) : DEFAULT_PREREQ.getBytes(StandardCharsets.UTF_8));
            put(z, root + "/config/blocked-words.txt", PropertiesWriter.blockedWords(spec).getBytes(StandardCharsets.UTF_8));
            put(z, root + "/README.txt", ("PDF Voice And Games - " + spec.clientName() + "\r\ndouble-click Application_run.bat.\r\nUpload a PDF, listen, enjoy. Stop_Application.bat closes everything.\r\n").getBytes(StandardCharsets.UTF_8));
        } catch (IOException | RuntimeException e) { Files.deleteIfExists(tmp); throw e; }
        Files.move(tmp, zip, StandardCopyOption.REPLACE_EXISTING);
        return zip;
    }

    /** Files a RUNNING copy leaves in the template folder (robot lock, logs, stop file) and files that are generated below - never part of a client edition. */
    static boolean skip(String rel) {
        String r = rel.toLowerCase(java.util.Locale.ROOT);
        return r.startsWith("config/") || r.startsWith("logs/") || r.startsWith("data/") || r.equals(".robot.lock") || r.equals("robot.stop")
                || r.endsWith(".lock") || r.endsWith(".log") || r.endsWith(".part") || r.endsWith(".original") || r.endsWith(".pid");
    }

    private static void put(ZipOutputStream z, String name, byte[] data) throws IOException {
        z.putNextEntry(new ZipEntry(name)); z.write(data); z.closeEntry();
    }
    private EditionPackager() {}
}
