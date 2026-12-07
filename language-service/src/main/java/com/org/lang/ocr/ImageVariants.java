package com.org.lang.ocr;

import javax.imageio.ImageIO;
import java.awt.Color;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

/**
 * V4.4.4.4.4 "colour-separated views": children's rhyme pictures put coloured, outlined, shadowed letters on busy illustrated backgrounds,
 * which a single grey-scale conversion destroys. Each view below makes the lettering the darkest, simplest thing in the picture in a different way;
 * the ensemble then keeps whichever view Tesseract reads as the most real language. Pure Java (java.awt), no extra library.
 */
public final class ImageVariants {

    public record View(String name, byte[] png) { }

    private ImageVariants() { }

    /** Up to {@code max} extra views of the picture (the original is read first, separately). Empty when the bytes are not a picture Java can decode. */
    public static List<View> make(byte[] image, int max) {
        BufferedImage src;
        try { src = ImageIO.read(new ByteArrayInputStream(image)); } catch (IOException e) { return List.of(); }
        if (src == null) return List.of();
        BufferedImage rgb = scaled(src);                                                     // about 2000 px on the long side: enough for letters, quick to read
        int w = rgb.getWidth(), h = rgb.getHeight();
        int[][] ch = new int[4][w * h];                                                      // 0 R, 1 G, 2 B, 3 grey
        for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) {
            int p = rgb.getRGB(x, y), r = (p >> 16) & 255, g = (p >> 8) & 255, b = p & 255, i = y * w + x;
            ch[0][i] = r; ch[1][i] = g; ch[2][i] = b; ch[3][i] = (r * 299 + g * 587 + b * 114) / 1000;
        }
        List<View> out = new ArrayList<>();
        add(out, "grey-stretch", gray(stretch(ch[3]), w, h), max);
        int best = bestChannel(ch);                                                          // the colour channel in which text and background differ most
        if (best != 3) add(out, "channel-" + "rgb".charAt(best), gray(stretch(ch[best]), w, h), max);
        for (int[] k : colourClusters(rgb, w, h)) add(out, "ink-colour-" + k[0], gray(clusterMask(rgb, w, h, k), w, h), max);   // lettering of one flat colour (outlined / shadowed letters)
        add(out, "local-threshold", gray(localThreshold(stretch(ch[3]), w, h, false), w, h), max);
        add(out, "local-threshold-inverted", gray(localThreshold(stretch(ch[3]), w, h, true), w, h), max);   // light lettering on a dark picture
        add(out, "saturation-key", gray(stretch(saturationKey(rgb, w, h)), w, h), max);      // letters in a strong colour on a pale page become black
        return out;
    }

    private static void add(List<View> out, String name, BufferedImage im, int max) {
        if (out.size() >= max) return;
        try {
            ByteArrayOutputStream bo = new ByteArrayOutputStream();
            ImageIO.write(im, "png", bo);
            out.add(new View(name, bo.toByteArray()));
        } catch (IOException ignored) { /* the view is simply skipped */ }
    }

    static BufferedImage scaled(BufferedImage src) {
        int long_ = Math.max(src.getWidth(), src.getHeight());
        double f = long_ < 1400 ? 2.0 : long_ > 2600 ? 2600.0 / long_ : 1.0;                 // small pictures are enlarged, huge ones reduced
        int w = Math.max(1, (int) Math.round(src.getWidth() * f)), h = Math.max(1, (int) Math.round(src.getHeight() * f));
        BufferedImage o = new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB);
        var g = o.createGraphics();
        g.setColor(Color.WHITE); g.fillRect(0, 0, w, h);                                     // transparent PNG: white, not black
        g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
        g.drawImage(src, 0, 0, w, h, null);
        g.dispose();
        return o;
    }

    /** Contrast stretch: the 2nd and 98th percentile become 0 and 255. */
    static int[] stretch(int[] v) {
        int[] hist = new int[256];
        for (int a : v) hist[a]++;
        int lo = 0, hi = 255, n = v.length, acc = 0;
        for (int i = 0; i < 256; i++) { acc += hist[i]; if (acc >= n * 0.02) { lo = i; break; } }
        acc = 0;
        for (int i = 255; i >= 0; i--) { acc += hist[i]; if (acc >= n * 0.02) { hi = i; break; } }
        if (hi - lo < 16) return v;
        int[] o = new int[n];
        for (int i = 0; i < n; i++) o[i] = Math.max(0, Math.min(255, (v[i] - lo) * 255 / (hi - lo)));
        return o;
    }

    /** The channel with the largest spread (standard deviation) = the one where lettering stands out most. 3 = plain grey. */
    static int bestChannel(int[][] ch) {
        int best = 3; double bestSd = sd(ch[3]) * 1.05;                                       // grey is kept unless a channel is clearly better
        for (int c = 0; c < 3; c++) { double s = sd(ch[c]); if (s > bestSd) { bestSd = s; best = c; } }
        return best;
    }

    static double sd(int[] v) {
        double m = 0; for (int a : v) m += a; m /= v.length;
        double s = 0; for (int a : v) s += (a - m) * (a - m);
        return Math.sqrt(s / v.length);
    }

    /** Adaptive (local-mean) threshold using an integral image: robust against shadows, gradients and photographed pages. */
    static int[] localThreshold(int[] g, int w, int h, boolean invert) {
        long[] sum = new long[(w + 1) * (h + 1)];
        for (int y = 0; y < h; y++) {
            long row = 0;
            for (int x = 0; x < w; x++) { row += g[y * w + x]; sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1] + row; }
        }
        int r = Math.max(8, Math.min(w, h) / 24);
        int[] o = new int[w * h];
        for (int y = 0; y < h; y++) {
            int y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
            for (int x = 0; x < w; x++) {
                int x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
                long s = sum[y1 * (w + 1) + x1] - sum[y0 * (w + 1) + x1] - sum[y1 * (w + 1) + x0] + sum[y0 * (w + 1) + x0];
                double mean = (double) s / ((x1 - x0) * (y1 - y0));
                boolean ink = invert ? g[y * w + x] > mean * 1.12 + 6 : g[y * w + x] < mean * 0.88 - 6;
                o[y * w + x] = ink ? 0 : 255;
            }
        }
        return o;
    }

    /** 255 - saturation*value: strongly coloured pixels turn dark, pale paper stays white. */
    static int[] saturationKey(BufferedImage rgb, int w, int h) {
        int[] o = new int[w * h];
        float[] hsb = new float[3];
        for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) {
            int p = rgb.getRGB(x, y);
            Color.RGBtoHSB((p >> 16) & 255, (p >> 8) & 255, p & 255, hsb);
            o[y * w + x] = 255 - Math.round(255f * hsb[1] * (0.4f + 0.6f * hsb[2]));
        }
        return o;
    }

    /** k-means (k = 5) on a sample of the pixels; returns {id, r, g, b} of the clusters that could be lettering (1.5 % - 20 % of the picture), best candidates first. */
    static List<int[]> colourClusters(BufferedImage rgb, int w, int h) {
        int step = Math.max(1, (int) Math.sqrt((double) w * h / 20000.0));
        List<int[]> px = new ArrayList<>();
        for (int y = 0; y < h; y += step) for (int x = 0; x < w; x += step) { int p = rgb.getRGB(x, y); px.add(new int[]{(p >> 16) & 255, (p >> 8) & 255, p & 255}); }
        int k = 5;
        double[][] c = new double[k][3];
        for (int i = 0; i < k; i++) { int[] q = px.get((int) ((i + 0.5) * px.size() / k)); c[i] = new double[]{q[0], q[1], q[2]}; }
        int[] assign = new int[px.size()];
        for (int it = 0; it < 8; it++) {
            double[][] sum = new double[k][3]; int[] cnt = new int[k];
            for (int i = 0; i < px.size(); i++) {
                int[] q = px.get(i); int b = 0; double bd = Double.MAX_VALUE;
                for (int j = 0; j < k; j++) { double d = sq(q[0] - c[j][0]) + sq(q[1] - c[j][1]) + sq(q[2] - c[j][2]); if (d < bd) { bd = d; b = j; } }
                assign[i] = b; cnt[b]++; sum[b][0] += q[0]; sum[b][1] += q[1]; sum[b][2] += q[2];
            }
            for (int j = 0; j < k; j++) if (cnt[j] > 0) c[j] = new double[]{sum[j][0] / cnt[j], sum[j][1] / cnt[j], sum[j][2] / cnt[j]};
        }
        int[] cnt = new int[k];
        for (int a : assign) cnt[a]++;
        List<int[]> out = new ArrayList<>();
        for (int j = 0; j < k; j++) {
            double share = (double) cnt[j] / px.size();
            if (share >= 0.015 && share <= 0.20) out.add(new int[]{j, (int) c[j][0], (int) c[j][1], (int) c[j][2], (int) (Math.abs(share - 0.06) * 10000)});
        }
        out.sort((a, b) -> Integer.compare(a[4], b[4]));                                       // closest to a typical lettering share first
        return out.size() > 2 ? new ArrayList<>(out.subList(0, 2)) : out;
    }

    static double sq(double v) { return v * v; }

    /** Pixels close to the cluster colour become black, everything else white. */
    static int[] clusterMask(BufferedImage rgb, int w, int h, int[] k) {
        int[] o = new int[w * h];
        for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) {
            int p = rgb.getRGB(x, y);
            double d = Math.sqrt(sq(((p >> 16) & 255) - k[1]) + sq(((p >> 8) & 255) - k[2]) + sq((p & 255) - k[3]));
            o[y * w + x] = d < 60 ? 0 : 255;
        }
        return o;
    }

    static BufferedImage gray(int[] v, int w, int h) {
        BufferedImage o = new BufferedImage(w, h, BufferedImage.TYPE_BYTE_GRAY);
        o.getRaster().setPixels(0, 0, w, h, v);
        return o;
    }

    // ---- V5.3.1 layout views: spreadsheet / grid / table screenshots, framed notice boards -------------------------------------------------------
    /**
     * Pictures that are a GRID or a FRAME (Excel / table screenshots, timetables, notice boards with borders): the ruling lines and the outer frame are
     * what confuse Tesseract (cell lines read as "|" and "_", rows merged). These views remove the long straight lines and the border and keep the lettering.
     * Used by OcrEnsemble only after the plain reading was not good enough, so ordinary pages cost nothing extra. Never changes {@link #make}.
     */
    public static List<View> layout(byte[] image) {
        BufferedImage src;
        try { src = ImageIO.read(new ByteArrayInputStream(image)); } catch (IOException e) { return List.of(); }
        if (src == null) return List.of();
        BufferedImage rgb = scaled(src);
        int w = rgb.getWidth(), h = rgb.getHeight();
        int[] g = new int[w * h];
        long sum = 0;
        for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) {
            int p = rgb.getRGB(x, y);
            int v = (((p >> 16) & 255) * 299 + ((p >> 8) & 255) * 587 + (p & 255) * 114) / 1000;
            g[y * w + x] = v; sum += v;
        }
        boolean dark = sum / (double) (w * h) < 110;                                          // dark-theme sheet: light text on dark cells
        int[] ink = localThreshold(stretch(g), w, h, dark);                                   // 0 = ink, 255 = paper
        List<View> out = new ArrayList<>();
        int[] clean = ink.clone();
        int lines = removeLines(clean, w, h);
        trimFrame(clean, w, h);
        if (lines > 0) add(out, "grid-removed", gray(clean, w, h), 9);
        int[] framed = ink.clone();
        trimFrame(framed, w, h);
        add(out, "frame-trimmed", gray(framed, w, h), 9);
        add(out, "grid-grey-soft", gray(whitenLines(stretch(g), clean, ink, w, h), w, h), 9);   // the grey picture with only the ruling lines painted out (keeps thin letters intact)
        return out;
    }

    /** Whitens horizontal / vertical dark runs longer than 1/12 of the side (thin: up to 6 px). Returns the number of runs removed. */
    static int removeLines(int[] a, int w, int h) {
        int minH = Math.max(40, w / 12), minV = Math.max(40, h / 12), n = 0;
        boolean[] kill = new boolean[w * h];
        for (int y = 0; y < h; y++) {
            int x = 0;
            while (x < w) {
                if (a[y * w + x] != 0) { x++; continue; }
                int s = x; while (x < w && a[y * w + x] == 0) x++;
                if (x - s >= minH) { for (int k = s; k < x; k++) kill[y * w + k] = true; n++; }
            }
        }
        for (int x = 0; x < w; x++) {
            int y = 0;
            while (y < h) {
                if (a[y * w + x] != 0) { y++; continue; }
                int s = y; while (y < h && a[y * w + x] == 0) y++;
                if (y - s >= minV) { for (int k = s; k < y; k++) kill[k * w + x] = true; n++; }
            }
        }
        // letters crossing a line lose a pixel row/column only; thicken the removal by one pixel so anti-aliased line edges go too
        for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) {
            if (kill[y * w + x]) a[y * w + x] = 255;
            else if (a[y * w + x] == 0 && ((x > 0 && kill[y * w + x - 1] && (x + 1 >= w || a[y * w + x + 1] != 0)) || (y > 0 && kill[(y - 1) * w + x] && (y + 1 >= h || a[(y + 1) * w + x] != 0)))) a[y * w + x] = 255;
        }
        return n;
    }

    /** Clears a 1.2 % border: the frame of a notice board / the window edge of a screenshot. */
    static void trimFrame(int[] a, int w, int h) {
        int bx = Math.max(3, w / 80), by = Math.max(3, h / 80);
        for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) if (x < bx || y < by || x >= w - bx || y >= h - by) a[y * w + x] = 255;
    }

    /** The stretched grey picture where the pixels that were ruling lines (ink in {@code ink} but gone in {@code clean}) are painted white. */
    static int[] whitenLines(int[] grey, int[] clean, int[] ink, int w, int h) {
        int[] o = grey.clone();
        for (int i = 0; i < o.length; i++) if (ink[i] == 0 && clean[i] == 255) o[i] = 255;
        return o;
    }

    /** True when the picture is a table / spreadsheet grid: at least 3 long horizontal and 2 long vertical ruling lines. Looks at a small copy only (fast). */
    public static boolean isGrid(byte[] image) {
        try {
            BufferedImage src = ImageIO.read(new ByteArrayInputStream(image));
            if (src == null) return false;
            double f = Math.min(1.0, 700.0 / Math.max(src.getWidth(), src.getHeight()));
            int w = Math.max(8, (int) (src.getWidth() * f)), h = Math.max(8, (int) (src.getHeight() * f));
            BufferedImage o = new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB);
            var g = o.createGraphics(); g.setColor(Color.WHITE); g.fillRect(0, 0, w, h); g.drawImage(src, 0, 0, w, h, null); g.dispose();
            int[] v = new int[w * h]; long sum = 0;
            for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) { int p = o.getRGB(x, y); int t = (((p >> 16) & 255) * 299 + ((p >> 8) & 255) * 587 + (p & 255) * 114) / 1000; v[y * w + x] = t; sum += t; }
            boolean dark = sum / (double) (w * h) < 110;
            int[] ink = localThreshold(stretch(v), w, h, dark);
            int hl = 0, vl = 0, minH = (int) (w * 0.35), minV = (int) (h * 0.30), lastY = -9, lastX = -9;
            for (int y = 0; y < h; y++) { int run = 0, best = 0; for (int x = 0; x < w; x++) { if (ink[y * w + x] == 0) { run++; if (run > best) best = run; } else run = 0; } if (best >= minH && y - lastY > 3) { hl++; lastY = y; } }
            for (int x = 0; x < w; x++) { int run = 0, best = 0; for (int y = 0; y < h; y++) { if (ink[y * w + x] == 0) { run++; if (run > best) best = run; } else run = 0; } if (best >= minV && x - lastX > 3) { vl++; lastX = x; } }
            return hl >= 3 && vl >= 2;
        } catch (IOException | RuntimeException e) { return false; }
    }
}
