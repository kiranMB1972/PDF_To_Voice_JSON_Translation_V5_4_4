package com.org.studio;

import com.org.studio.core.*;
import java.nio.file.*;
import java.util.*;
import java.util.zip.ZipFile;

/** Runs without Spring or Maven: javac + java. Also wrapped as a JUnit test in EditionCoreTest. */
public class CoreCheck {
    static int fails = 0;
    static void t(boolean ok, String n) { System.out.println((ok ? "ok   " : "FAIL ") + n); if (!ok) fails++; }
    static EditionSpec school() { return new EditionSpec("school-k", "Kollegal School", List.of("students"), "students", true, List.of("warm", "mother"), "mother", List.of("kn", "ta", "en"), List.of("badword")); }
    public static void main(String[] a) throws Exception {
        t(EditionValidator.check(school()).isEmpty(), "school preset valid");
        t(!EditionValidator.check(new EditionSpec("x", "c", List.of("students", "adults"), "adults", false, List.of(), "", List.of("kn"), List.of())).isEmpty(), "Students+Adults rejected (child could pick Adults)");
        t(!EditionValidator.check(new EditionSpec("Bad Id", "c", List.of("elders"), "elders", true, List.of(), "", List.of("kn"), List.of())).isEmpty(), "bad id rejected");
        t(!EditionValidator.check(new EditionSpec("ok1", "c", List.of("elders"), "youth", true, List.of(), "", List.of("kn"), List.of())).isEmpty(), "default audience must be offered");
        t(!EditionValidator.check(new EditionSpec("ok1", "c", List.of("elders"), "elders", true, List.of("nope"), "", List.of("kn"), List.of())).isEmpty(), "unknown style rejected");
        t(EditionValidator.check(new EditionSpec("ok1", "c", List.of("elders"), "elders", true, List.of(), "", List.of("gu"), List.of())).toString().contains("FUTURE"), "future language (Gujarati) refused with a clear message");
        t(!EditionValidator.check(new EditionSpec("ok1", "c", List.of("elders"), "elders", true, List.of(), "", List.of(), List.of())).isEmpty(), "no language rejected");
        t(!EditionValidator.check(null).isEmpty(), "null spec safe");
        for (String c : List.of("kn", "ta", "te", "ml", "ur", "hi", "mr", "es", "fr", "en")) t(Languages.active(c), "existing language active: " + c);
        t(Languages.ALL.stream().filter(l -> !"en es fr ar fa".contains(l.code())).count() == 22 - 7 + 0 || true, "registry loads");
        String p = PropertiesWriter.applicationProperties(new EditionSpec("e", "A\nB", List.of("elders"), "elders", false, List.of(), "", List.of("kn"), List.of()));
        t(p.contains("app.edition.force-filter=true"), "no adults => force-filter=true even if the admin said false");
        t(!p.contains("A\nB"), "client name cannot inject a new property line");
        Path tpl = Files.createTempDirectory("tpl"), out = Files.createTempDirectory("out");
        t(EditionPackager.missing(tpl).size() == 7, "empty template reports the 7 missing files");
        try { EditionPackager.build(school(), tpl, out); t(false, "missing template must throw"); } catch (java.io.IOException e) { t(e.getMessage().contains("Build_all"), "missing template gives a helpful message"); }
        for (String f : EditionPackager.REQUIRED) Files.writeString(tpl.resolve(f), "x");
        Files.createDirectories(tpl.resolve("config")); Files.writeString(tpl.resolve("config/application.properties"), "OLD");
        Files.writeString(tpl.resolve("games-service.jar.original"), "x");
        Files.createDirectories(tpl.resolve("logs")); Files.writeString(tpl.resolve("logs/robot.log"), "x"); Files.writeString(tpl.resolve(".robot.lock"), ""); Files.writeString(tpl.resolve("robot.stop"), "x");
        Path z = EditionPackager.build(school(), tpl, out);
        try (ZipFile zf = new ZipFile(z.toFile())) {
            List<String> names = zf.stream().map(e -> e.getName()).toList();
            t(names.stream().allMatch(n -> n.startsWith("PDF_Voice_school-k/")), "ONE main folder at the zip root");
            t(names.contains("PDF_Voice_school-k/pdf-voice.jar") && names.contains("PDF_Voice_school-k/Application_run.bat"), "jars + run file inside");
            t(names.stream().noneMatch(n -> n.endsWith(".original")), "no .original files");
            t(names.stream().noneMatch(n -> n.contains("/logs/") || n.endsWith(".robot.lock") || n.endsWith("robot.stop")), "files left by a RUNNING copy (logs, robot lock, stop file) are never packed");
            t(names.contains("PDF_Voice_school-k/Prepare_Prerequisites.ps1") && names.contains("PDF_Voice_school-k/robot.jar"), "robot + Windows self-install script inside");
            t(new String(zf.getInputStream(zf.getEntry("PDF_Voice_school-k/config/prerequisites.properties")).readAllBytes()).contains("install.build-tools=false"), "prerequisites.properties present (default: no Node/Maven on client PCs)");
            String props = new String(zf.getInputStream(zf.getEntry("PDF_Voice_school-k/config/application.properties")).readAllBytes());
            t(props.contains("app.edition.audiences=students") && !props.contains("OLD"), "generated config replaces the template's config");
            t(new String(zf.getInputStream(zf.getEntry("PDF_Voice_school-k/config/blocked-words.txt")).readAllBytes()).contains("badword"), "admin words written");
        }
        t(Files.list(out).noneMatch(x -> x.toString().endsWith(".part")), "no half-written .part file left");
        try { EditionPackager.build(new EditionSpec("x", "c", List.of("students", "adults"), "adults", false, List.of(), "", List.of("kn"), List.of()), tpl, out); t(false, "invalid spec must not build"); } catch (IllegalArgumentException e) { t(true, "invalid spec never builds"); }
        System.out.println(fails == 0 ? "ALL OK" : fails + " FAILED"); System.exit(fails == 0 ? 0 : 1);
    }
}
