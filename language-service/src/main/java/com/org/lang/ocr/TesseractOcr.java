package com.org.lang.ocr;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeUnit;
import java.util.regex.Pattern;

/**
 * Reads the text of a page image with Tesseract (command line: free, offline, covers every language of this project).
 * The image is written to a temporary file, "tesseract <file> stdout -l kan+eng --psm 3" is run with a time limit, the file is always removed.
 */
public final class TesseractOcr {

    /** App language code -> Tesseract language code. */
    public static final Map<String, String> CODES = Map.ofEntries(Map.entry("kn", "kan"), Map.entry("ta", "tam"), Map.entry("te", "tel"), Map.entry("ml", "mal"), Map.entry("ur", "urd"),
            Map.entry("hi", "hin"), Map.entry("mr", "mar"), Map.entry("en", "eng"), Map.entry("es", "spa"), Map.entry("fr", "fra"),
            // V4.4.3 coastal languages: Arabic, Persian, Sanskrit have Tesseract data; Tulu is written in the Kannada script and Konkani in Devanagari (or Kannada: choose kn)
            Map.entry("ar", "ara"), Map.entry("fa", "fas"), Map.entry("sa", "san"), Map.entry("tcy", "kan"), Map.entry("kok", "mar"));

    private static final Pattern LANGS = Pattern.compile("[a-z_]{3,8}(\\+[a-z_]{3,8}){0,3}");

    public record Result(String text, String lang, long millis, int characters) { }

    public static class OcrException extends RuntimeException {
        private final String code;
        public OcrException(String code, String message, Throwable cause) { super(message, cause); this.code = code; }
        public String code() { return code; }
    }

    private final String binary;
    private final int timeoutSeconds;

    private final String tessdata;               // folder with the *.traineddata files this application installed (or null: Tesseract's own)

    public TesseractOcr(String binary, int timeoutSeconds) {
        String b; String td;
        try { b = resolveBinary(binary); } catch (RuntimeException e) { b = binary == null || binary.isBlank() ? "tesseract" : binary.strip(); }     // never stop the service from starting
        try { td = findTessdata(); } catch (RuntimeException e) { td = null; }
        this.binary = b;
        this.tessdata = td;
        this.timeoutSeconds = Math.max(5, timeoutSeconds);
    }

    /** V4.4.4.4.4: "tesseract" is looked up on the PATH, then in the places the installers use (Windows, Linux, macOS), so a PC where Tesseract was installed but is not on the PATH still works. */
    static String resolveBinary(String configured) {
        String name = configured == null || configured.isBlank() ? "tesseract" : configured.strip();
        if (!name.equals("tesseract")) return name;                                                    // an explicit path or name from lang.ocr.binary is respected
        boolean win = System.getProperty("os.name", "").toLowerCase().contains("win");
        String exe = win ? "tesseract.exe" : "tesseract";
        String path = System.getenv("PATH");
        if (path != null) for (String d : path.split(java.io.File.pathSeparator)) { if (isFile(d.strip().replace("\"", ""), exe)) return name; }
        List<String> cands = new ArrayList<>();
        String local = System.getenv("LOCALAPPDATA"), pf = System.getenv("ProgramFiles"), pf86 = System.getenv("ProgramFiles(x86)"), home = System.getProperty("user.home");
        if (win) {
            if (local != null) { cands.add(local + "\\PdfVoiceAndGames\\runtime\\tesseract\\" + exe); cands.add(local + "\\Programs\\Tesseract-OCR\\" + exe); }
            if (pf != null) cands.add(pf + "\\Tesseract-OCR\\" + exe);
            if (pf86 != null) cands.add(pf86 + "\\Tesseract-OCR\\" + exe);
            cands.add("C:\\Program Files\\Tesseract-OCR\\" + exe);
        } else {
            cands.add("/usr/bin/tesseract"); cands.add("/usr/local/bin/tesseract"); cands.add("/opt/homebrew/bin/tesseract");
            if (home != null) cands.add(home + "/.pdfvoice/runtime/tesseract/bin/tesseract");
        }
        for (String c : cands) { if (isFile(c)) return c; }
        return name;
    }

    /** True when the file exists. A damaged PATH entry (quotes, a stray character) on Windows throws InvalidPathException - it is just "not here", never a start-up failure. */
    static boolean isFile(String first, String... more) {
        try {
            if (first == null || first.isBlank()) return false;
            return Files.isRegularFile(Path.of(first, more));
        } catch (RuntimeException e) {
            return false;
        }
    }

    /** The data folder the PC check fills (%LOCALAPPDATA%\\PdfVoiceAndGames\\runtime\\tessdata, or ~/.pdfvoice/runtime/tessdata); TESSDATA_PREFIX from the environment wins. */
    static String findTessdata() {
        String env = System.getenv("TESSDATA_PREFIX");
        if (env != null && !env.isBlank()) return null;
        String local = System.getenv("LOCALAPPDATA"), home = System.getProperty("user.home");
        List<Path> c = new ArrayList<>();
        try {
            if (local != null) c.add(Path.of(local, "PdfVoiceAndGames", "runtime", "tessdata"));
            if (home != null) c.add(Path.of(home, ".pdfvoice", "runtime", "tessdata"));
        } catch (java.nio.file.InvalidPathException e) { return null; }
        for (Path d : c) { if (Files.isDirectory(d)) return d.toString(); }
        return null;
    }

    private ProcessBuilder builder(String... args) {
        List<String> cmd = new ArrayList<>();
        cmd.add(binary);
        for (String a : args) cmd.add(a);
        ProcessBuilder pb = new ProcessBuilder(cmd);
        if (tessdata != null) pb.environment().put("TESSDATA_PREFIX", tessdata);
        return pb;
    }

    /** App code ("kn"), Tesseract code ("kan") or a combination ("kan+eng", "kn+en") -> a validated Tesseract language string. */
    public static String toTesseract(String lang) {
        if (lang == null || lang.isBlank()) return "eng";
        StringBuilder sb = new StringBuilder();
        for (String part : lang.toLowerCase().split("\\+")) {
            String p = part.strip();
            String t = CODES.getOrDefault(p, p.equals("en") ? "eng" : p);
            if (!t.matches("[a-z_]{3,8}")) throw new OcrException("OCR_BAD_LANGUAGE", "Unknown OCR language: " + part, null);
            if (sb.length() > 0) sb.append('+');
            sb.append(t);
        }
        String s = sb.toString();
        if (!LANGS.matcher(s).matches()) throw new OcrException("OCR_BAD_LANGUAGE", "Unknown OCR language: " + lang, null);
        return s;
    }

    /** Languages the installed Tesseract has data for, or an empty list when Tesseract is not installed. */
    public List<String> installedLanguages() {
        try {
            Process p = builder("--list-langs").redirectErrorStream(true).start();
            String out = new String(p.getInputStream().readAllBytes(), StandardCharsets.UTF_8);
            if (!p.waitFor(15, TimeUnit.SECONDS)) { p.destroyForcibly(); return List.of(); }
            List<String> langs = new ArrayList<>();
            for (String line : out.split("\\R")) { String t = line.strip(); if (t.matches("[a-z_]{3,8}")) langs.add(t); }
            return langs;
        } catch (IOException e) {
            return List.of();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return List.of();
        }
    }

    public boolean available() { return !installedLanguages().isEmpty(); }

    public Result read(byte[] image, String lang, int psm) {
        if (image == null || image.length < 16) throw new OcrException("OCR_BAD_IMAGE", "There is no image to read", null);
        String tl = toTesseract(lang);
        Path img = null;
        long t0 = System.nanoTime();
        try {
            img = Files.createTempFile("lang-ocr-", ".img");
            Files.write(img, image);
            Process p = builder(img.toString(), "stdout", "-l", tl, "--psm", String.valueOf(psm < 0 || psm > 13 ? 3 : psm)).start();
            byte[] out = p.getInputStream().readAllBytes();
            String err = new String(p.getErrorStream().readAllBytes(), StandardCharsets.UTF_8);
            if (!p.waitFor(timeoutSeconds, TimeUnit.SECONDS)) {
                p.destroyForcibly();
                throw new OcrException("OCR_TIMEOUT", "Tesseract did not finish within " + timeoutSeconds + " seconds", null);
            }
            if (p.exitValue() != 0) {
                boolean missing = err.contains("Failed loading language") || err.contains("Error opening data file");
                String why = missing ? "The Tesseract language data for '" + tl + "' is not installed" : "Tesseract stopped with an error: " + err.strip().replaceAll("\\s+", " ");
                throw new OcrException(missing ? "OCR_LANGUAGE_MISSING" : "OCR_FAILED", why, null);
            }
            String text = tidy(new String(out, StandardCharsets.UTF_8));
            return new Result(text, tl, (System.nanoTime() - t0) / 1_000_000, text.length());
        } catch (IOException e) {
            throw new OcrException("OCR_UNAVAILABLE", "Tesseract could not be started (is it installed?): " + e.getMessage(), e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new OcrException("OCR_FAILED", "The reading was cancelled", e);
        } finally {
            if (img != null) { try { Files.deleteIfExists(img); } catch (IOException ignored) { /* temp file */ } }
        }
    }

    /** NFC, no form feeds, trailing blanks removed, three or more blank lines collapsed into one paragraph break. */
    static String tidy(String raw) {
        String s = Normalizer.normalize(raw.replace("\f", "\n").replace("\r\n", "\n"), Normalizer.Form.NFC);
        s = s.replaceAll("[ \\t]+\\n", "\n").replaceAll("\\n{3,}", "\n\n");
        return s.strip();
    }
}
