package com.org.pdfplatform.volume;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.TimeUnit;

/** V5.3.1 - macOS output volume through osascript (built in). Rare on school PCs, kept so the page works the same on an Apple computer. */
public final class MacVolumeBackend implements VolumeBackend {

    static boolean isMac() { return System.getProperty("os.name", "").toLowerCase().contains("mac"); }

    @Override
    public boolean supported() { return isMac(); }

    @Override
    public int level() throws Exception { return Integer.parseInt(run("output volume of (get volume settings)")); }

    @Override
    public boolean muted() throws Exception { return Boolean.parseBoolean(run("output muted of (get volume settings)")); }

    @Override
    public void setLevel(int percent) throws Exception { run("set volume output volume " + Math.max(0, Math.min(100, percent))); }

    @Override
    public void setMuted(boolean muted) throws Exception { run("set volume output muted " + muted); }

    private static String run(String script) throws IOException, InterruptedException {
        Process p = new ProcessBuilder("osascript", "-e", script).redirectErrorStream(true).start();
        String text = new String(p.getInputStream().readAllBytes(), StandardCharsets.UTF_8).trim();
        if (!p.waitFor(5, TimeUnit.SECONDS)) { p.destroyForcibly(); throw new IOException("osascript did not answer"); }
        if (p.exitValue() != 0) { throw new IOException(text); }
        return text;
    }
}
