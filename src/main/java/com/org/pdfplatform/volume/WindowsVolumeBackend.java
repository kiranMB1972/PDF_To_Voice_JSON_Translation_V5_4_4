package com.org.pdfplatform.volume;

import java.io.BufferedReader;
import java.io.BufferedWriter;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.OutputStreamWriter;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.concurrent.TimeUnit;

/**
 * V5.3.1 - Windows 10 / 11 master volume through the built-in Core Audio (IAudioEndpointVolume), driven by ONE long-lived PowerShell process
 * (nothing to install; a new PowerShell per slider move would take half a second each). The process is started on first use, talks over
 * stdin / stdout in single lines (G = get, S n = set level, M 0|1 = mute) and is stopped when the application stops.
 * The default playback device is looked up again for every command, so plugging in headphones or switching speakers keeps working.
 * Not thread-safe on purpose: {@link SystemVolumeService} calls it from ONE worker thread only.
 */
public final class WindowsVolumeBackend implements VolumeBackend {

    /** C# 5 (Windows PowerShell 5.1 compiles it with the .NET Framework that every Windows 10 has). */
    static final String SCRIPT = String.join("\n",
            "Add-Type -TypeDefinition @'",
            "using System;",
            "using System.Runtime.InteropServices;",
            "[Guid(\"5CDF2C82-841E-4546-9722-0CF74078229A\"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]",
            "interface IAudioEndpointVolume { int f(); int g(); int h(); int i();",
            "  int SetMasterVolumeLevelScalar(float fLevel, ref Guid ctx); int j();",
            "  int GetMasterVolumeLevelScalar(out float pfLevel); int k(); int l(); int m(); int n();",
            "  int SetMute([MarshalAs(UnmanagedType.Bool)] bool bMute, ref Guid ctx);",
            "  int GetMute([MarshalAs(UnmanagedType.Bool)] out bool pbMute); }",
            "[Guid(\"D666063F-1587-4E43-81F1-B948E807363F\"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]",
            "interface IMMDevice { int Activate(ref Guid id, int clsCtx, IntPtr activationParams, out IAudioEndpointVolume aev); }",
            "[Guid(\"A95664D2-9614-4F35-A746-DE8DB63617E6\"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]",
            "interface IMMDeviceEnumerator { int f(); int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice endpoint); }",
            "[ComImport, Guid(\"BCDE0395-E52F-467C-8E3D-C4579291692E\")] class MMDeviceEnumeratorComObject { }",
            "public class WnAudio {",
            "  static IAudioEndpointVolume Ep() {",
            "    IMMDeviceEnumerator en = (IMMDeviceEnumerator)(new MMDeviceEnumeratorComObject());",
            "    IMMDevice dev; Marshal.ThrowExceptionForHR(en.GetDefaultAudioEndpoint(0, 1, out dev));",
            "    Guid iid = typeof(IAudioEndpointVolume).GUID; IAudioEndpointVolume v;",
            "    Marshal.ThrowExceptionForHR(dev.Activate(ref iid, 23, IntPtr.Zero, out v)); return v; }",
            "  public static int Level() { float f; Marshal.ThrowExceptionForHR(Ep().GetMasterVolumeLevelScalar(out f)); return (int)Math.Round(f * 100); }",
            "  public static bool Muted() { bool b; Marshal.ThrowExceptionForHR(Ep().GetMute(out b)); return b; }",
            "  public static void SetLevel(int p) { Guid c = Guid.Empty; if (p < 0) p = 0; if (p > 100) p = 100; Marshal.ThrowExceptionForHR(Ep().SetMasterVolumeLevelScalar(p / 100f, ref c)); }",
            "  public static void SetMute(bool m) { Guid c = Guid.Empty; Marshal.ThrowExceptionForHR(Ep().SetMute(m, ref c)); }",
            "}",
            "'@",
            "[Console]::Out.WriteLine('READY'); [Console]::Out.Flush()",
            "while (($l = [Console]::In.ReadLine()) -ne $null) {",
            "  try {",
            "    $p = $l.Split(' ')",
            "    if ($p[0] -eq 'S') { [WnAudio]::SetLevel([int]$p[1]) } elseif ($p[0] -eq 'M') { [WnAudio]::SetMute($p[1] -eq '1') }",
            "    $r = 'OK ' + [WnAudio]::Level() + ' ' + [int][WnAudio]::Muted()",
            "  } catch { $r = 'ERR ' + $_.Exception.Message.Replace([string][char]13, ' ').Replace([string][char]10, ' ') }",
            "  [Console]::Out.WriteLine($r); [Console]::Out.Flush()",
            "}");

    private static final long START_TIMEOUT_MS = 20_000, ANSWER_TIMEOUT_MS = 5_000;

    private Process proc;
    private BufferedWriter in;
    private BufferedReader out;
    private Path script;

    static boolean isWindows() { return System.getProperty("os.name", "").toLowerCase().contains("win"); }

    @Override
    public boolean supported() { return isWindows(); }

    @Override
    public int level() throws Exception { return Integer.parseInt(ask("G")[0]); }

    @Override
    public boolean muted() throws Exception { return "1".equals(ask("G")[1]); }

    @Override
    public void setLevel(int percent) throws Exception { ask("S " + Math.max(0, Math.min(100, percent))); }

    @Override
    public void setMuted(boolean muted) throws Exception { ask("M " + (muted ? 1 : 0)); }

    private String[] ask(String command) throws Exception {
        ensureStarted();
        in.write(command);
        in.newLine();
        in.flush();
        String line = readLine(ANSWER_TIMEOUT_MS);
        if (line == null) { stop(); throw new IOException("The sound helper did not answer"); }
        if (line.startsWith("ERR ")) { throw new IOException(line.substring(4)); }
        String[] p = line.split(" ");
        if (p.length < 3 || !"OK".equals(p[0])) { stop(); throw new IOException("Unexpected answer from the sound helper: " + line); }
        return new String[]{p[1], p[2]};
    }

    private void ensureStarted() throws Exception {
        if (proc != null && proc.isAlive()) { return; }
        stop();
        script = Files.createTempFile("wn-volume-", ".ps1");
        Files.writeString(script, SCRIPT, StandardCharsets.UTF_8);
        proc = new ProcessBuilder("powershell.exe", "-NoLogo", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", script.toString())
                .redirectErrorStream(true).start();
        in = new BufferedWriter(new OutputStreamWriter(proc.getOutputStream(), StandardCharsets.UTF_8));
        out = new BufferedReader(new InputStreamReader(proc.getInputStream(), StandardCharsets.UTF_8));
        String hello = readLine(START_TIMEOUT_MS);
        if (!"READY".equals(hello)) { stop(); throw new IOException("The sound helper did not start" + (hello == null ? "" : ": " + hello)); }
    }

    /** A blocking readLine with a time limit (the PowerShell process must never be able to hang the volume bar). */
    private String readLine(long timeoutMs) throws IOException {
        long end = System.nanoTime() + TimeUnit.MILLISECONDS.toNanos(timeoutMs);
        while (System.nanoTime() < end) {
            if (out.ready()) { return out.readLine(); }
            if (!proc.isAlive() && !out.ready()) { return null; }
            try { Thread.sleep(5); } catch (InterruptedException e) { Thread.currentThread().interrupt(); return null; }
        }
        return null;
    }

    private void stop() {
        if (proc != null) { proc.destroyForcibly(); proc = null; }
        if (script != null) { try { Files.deleteIfExists(script); } catch (IOException e) { /* temp folder: harmless */ } script = null; }
    }

    @Override
    public void close() { stop(); }
}
