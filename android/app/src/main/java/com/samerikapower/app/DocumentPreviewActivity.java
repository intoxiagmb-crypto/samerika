package com.samerikapower.app;

import android.app.Activity;
import android.app.DownloadManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.graphics.pdf.PdfRenderer;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.ParcelFileDescriptor;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.CookieManager;
import android.widget.*;
import java.io.*;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Private, authenticated preview. No WebView/PDF.js or external viewer is involved. */
public final class DocumentPreviewActivity extends Activity {
    private static final class AccessException extends IOException {
        AccessException(String message) { super(message); }
    }
    private final ExecutorService io = Executors.newSingleThreadExecutor();
    private volatile boolean closed;
    // These resources are owned exclusively by io, including cleanup.
    private File file;
    private PdfRenderer renderer;
    private String url, name, agent, mime;
    private boolean hindi, busy;
    private int page, pageCount;
    private float zoom = 1;
    private TextView status, pageLabel;
    private ProgressBar progress;
    private Button previous, next, smaller, larger, retry;
    private ImageView image;
    private ScrollView vertical;
    private HorizontalScrollView horizontal;

    private String t(String en, String hi) { return hindi ? hi : en; }
    private int dp(int value) { return Math.round(value * getResources().getDisplayMetrics().density); }
    private boolean alive() { return !closed && !isFinishing() && !isDestroyed(); }
    private Button button(String label, String description) {
        Button button = new Button(this);
        button.setText(label); button.setContentDescription(description);
        button.setMinWidth(dp(44)); button.setMinimumWidth(dp(44));
        button.setMinHeight(dp(48)); button.setMinimumHeight(dp(48));
        button.setPadding(dp(6), 0, dp(6), 0);
        return button;
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        url = getIntent().getStringExtra("url");
        if (!MainActivity.trusted(url) || !"/api/files".equals(Uri.parse(url).getPath())) { finish(); return; }
        name = getIntent().getStringExtra("name");
        if (name == null) name = "Document";
        agent = getIntent().getStringExtra("agent");
        hindi = "hi".equals(getIntent().getStringExtra("language"));
        if (state != null) { page = Math.max(0, state.getInt("page")); zoom = Math.max(1, Math.min(3, state.getFloat("zoom", 1))); }
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL); root.setBackgroundColor(Color.WHITE);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom); return insets;
            });
        } else root.setFitsSystemWindows(true);
        LinearLayout header = new LinearLayout(this);
        header.setGravity(Gravity.CENTER_VERTICAL); header.setPadding(dp(12), dp(8), dp(12), 0);
        TextView title = new TextView(this);
        title.setText(t("Preview", "पूर्वावलोकन") + "\n" + name); title.setTextSize(17); title.setTextColor(Color.rgb(20, 48, 80));
        header.addView(title, new LinearLayout.LayoutParams(0, -2, 1));
        Button close = button("×", t("Close preview", "पूर्वावलोकन बंद करें"));
        close.setOnClickListener(v -> finish()); header.addView(close); root.addView(header);
        Button download = button(t("Download", "डाउनलोड"), t("Download document", "दस्तावेज़ डाउनलोड करें"));
        download.setOnClickListener(v -> download()); root.addView(download);
        LinearLayout controls = new LinearLayout(this); controls.setGravity(Gravity.CENTER);
        previous = button("‹", t("Previous page", "पिछला पेज")); next = button("›", t("Next page", "अगला पेज"));
        smaller = button("−", t("Zoom out", "छोटा करें")); larger = button("+", t("Zoom in", "बड़ा करें"));
        pageLabel = new TextView(this); pageLabel.setGravity(Gravity.CENTER);
        controls.addView(previous); controls.addView(pageLabel, new LinearLayout.LayoutParams(0, -2, 1));
        controls.addView(next); controls.addView(smaller); controls.addView(larger); root.addView(controls);
        previous.setOnClickListener(v -> { page--; render(); }); next.setOnClickListener(v -> { page++; render(); });
        smaller.setOnClickListener(v -> { zoom -= .25f; render(); }); larger.setOnClickListener(v -> { zoom += .25f; render(); });
        progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progress.setIndeterminate(true); root.addView(progress, new LinearLayout.LayoutParams(-1, dp(3)));
        status = new TextView(this); status.setPadding(dp(16), dp(10), dp(16), dp(10));
        status.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE); root.addView(status);
        retry = button(t("Try again", "फिर कोशिश करें"), t("Retry preview", "पूर्वावलोकन फिर खोलें"));
        retry.setOnClickListener(v -> load()); root.addView(retry);
        vertical = new ScrollView(this); vertical.setBackgroundColor(Color.rgb(237, 242, 248));
        horizontal = new HorizontalScrollView(this);
        image = new ImageView(this); image.setAdjustViewBounds(true); image.setScaleType(ImageView.ScaleType.FIT_CENTER);
        horizontal.addView(image); vertical.addView(horizontal); root.addView(vertical, new LinearLayout.LayoutParams(-1, 0, 1));
        setContentView(root);
        if (Build.VERSION.SDK_INT >= 33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0, this::finish);
        load();
    }

    private void loading() {
        busy = true; retry.setVisibility(View.GONE); progress.setVisibility(View.VISIBLE);
        status.setText(t("Loading preview…", "पूर्वावलोकन लोड हो रहा है…")); status.setVisibility(View.VISIBLE);
        image.setVisibility(View.INVISIBLE); controls();
    }
    private void controls() {
        previous.setEnabled(!busy && page > 0); next.setEnabled(!busy && page + 1 < pageCount);
        smaller.setEnabled(!busy && pageCount > 0 && zoom > 1); larger.setEnabled(!busy && pageCount > 0 && zoom < 3);
        pageLabel.setText((pageCount > 0 ? (page + 1) + " / " + pageCount : "—") + "   " + Math.round(zoom * 100) + "%");
    }
    private void failure(String message) {
        runOnUiThread(() -> {
            if (!alive()) return;
            busy = false; pageCount = 0; controls(); progress.setVisibility(View.GONE);
            image.setImageDrawable(null); image.setVisibility(View.GONE);
            status.setText(message); status.setVisibility(View.VISIBLE); retry.setVisibility(View.VISIBLE);
        });
    }
    private void load() {
        if (busy) return;
        loading();
        final String cookie = CookieManager.getInstance().getCookie(url);
        io.execute(() -> {
            HttpURLConnection connection = null;
            try {
                cleanup();
                if (closed) return;
                connection = (HttpURLConnection) new URL(url).openConnection();
                connection.setInstanceFollowRedirects(false); connection.setUseCaches(false);
                connection.setConnectTimeout(15000); connection.setReadTimeout(20000);
                if (agent != null) connection.setRequestProperty("User-Agent", agent);
                if (cookie != null) connection.setRequestProperty("Cookie", cookie);
                int code = connection.getResponseCode();
                if (code == 401) throw new AccessException(t("Sign in again to preview this document.", "दस्तावेज़ देखने के लिए फिर साइन इन करें।"));
                if (code == 403) throw new AccessException(t("You do not have access to this document.", "आपको इस दस्तावेज़ को देखने की अनुमति नहीं है।"));
                if (code == 404) throw new AccessException(t("File not found.", "फ़ाइल नहीं मिली।"));
                if (code != 200) throw new IOException();
                String contentType = connection.getContentType();
                mime = contentType == null ? "" : contentType.split(";")[0].trim();
                if (!mime.equals("application/pdf") && !mime.equals("image/jpeg") && !mime.equals("image/png")) throw new IOException();
                int limit = 8 * 1024 * 1024;
                if (connection.getContentLengthLong() > limit) throw new IOException();
                file = File.createTempFile("document-preview-", ".tmp", getCacheDir());
                long deadline = android.os.SystemClock.elapsedRealtime() + 45000;
                try (InputStream input = connection.getInputStream(); OutputStream output = new FileOutputStream(file)) {
                    byte[] buffer = new byte[16384]; int n, total = 0;
                    while ((n = input.read(buffer)) != -1) {
                        total += n;
                        if (closed || total > limit || android.os.SystemClock.elapsedRealtime() > deadline) throw new IOException();
                        output.write(buffer, 0, n);
                    }
                }
                if (closed) { cleanup(); return; }
                final int count;
                if (mime.equals("application/pdf")) {
                    ParcelFileDescriptor descriptor = ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY);
                    try { renderer = new PdfRenderer(descriptor); }
                    catch (Exception e) { descriptor.close(); throw e; }
                    count = renderer.getPageCount();
                    if (count < 1) throw new IOException();
                } else count = 1;
                runOnUiThread(() -> {
                    if (!alive()) return;
                    pageCount = count; page = Math.min(page, count - 1); render();
                });
            } catch (SecurityException e) {
                cleanup(); failure(t("This PDF is password protected. Use Download to open it with your password.", "यह PDF पासवर्ड से सुरक्षित है। पासवर्ड से खोलने के लिए डाउनलोड करें।"));
            } catch (Exception e) {
                cleanup();
                // Only our access errors are user-facing; never expose URLs or session details.
                String message = e instanceof AccessException ? e.getMessage() : null;
                failure(message == null ? t("Unable to load preview. Check your connection and try again.", "पूर्वावलोकन नहीं खुला। इंटरनेट जाँचकर फिर कोशिश करें।") : message);
            } finally { if (connection != null) connection.disconnect(); }
        });
    }

    private void render() {
        loading();
        final int selected = page;
        final float scale = zoom;
        final int available = Math.max(1, getResources().getDisplayMetrics().widthPixels - dp(16));
        io.execute(() -> {
            Bitmap bitmap = null;
            try {
                if (closed || file == null) return;
                if (renderer != null) {
                    try (PdfRenderer.Page pdfPage = renderer.openPage(selected)) {
                        double ratio = Math.min(available * scale / pdfPage.getWidth(),
                            Math.sqrt(6000000.0 / ((double)pdfPage.getWidth() * pdfPage.getHeight())));
                        bitmap = Bitmap.createBitmap(Math.max(1, (int)(pdfPage.getWidth() * ratio)), Math.max(1, (int)(pdfPage.getHeight() * ratio)), Bitmap.Config.ARGB_8888);
                        bitmap.eraseColor(Color.WHITE);
                        pdfPage.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);
                    }
                } else {
                    BitmapFactory.Options options = new BitmapFactory.Options(); options.inJustDecodeBounds = true;
                    BitmapFactory.decodeFile(file.getPath(), options);
                    if (options.outWidth <= 0 || options.outHeight <= 0) throw new IOException();
                    options.inSampleSize = 1;
                    while ((double)options.outWidth * options.outHeight / options.inSampleSize / options.inSampleSize > 6000000) options.inSampleSize *= 2;
                    options.inJustDecodeBounds = false; bitmap = BitmapFactory.decodeFile(file.getPath(), options);
                    if (bitmap == null) throw new IOException();
                }
                final Bitmap ready = bitmap;
                runOnUiThread(() -> {
                    if (!alive()) { ready.recycle(); return; }
                    int displayWidth = Math.max(1, (int)(available * scale));
                    int displayHeight = Math.max(1, (int)((double)displayWidth * ready.getHeight() / ready.getWidth()));
                    image.setLayoutParams(new android.widget.FrameLayout.LayoutParams(displayWidth, displayHeight));
                    image.setImageBitmap(ready); image.setContentDescription(name + " · " + (selected + 1));
                    image.setVisibility(View.VISIBLE); vertical.scrollTo(0, 0); horizontal.scrollTo(0, 0);
                    busy = false; controls(); status.setVisibility(View.GONE); progress.setVisibility(View.GONE);
                });
            } catch (Exception | OutOfMemoryError e) {
                if (bitmap != null) bitmap.recycle();
                failure(t("Unable to preview this file. You can still download it.", "इस फ़ाइल का पूर्वावलोकन नहीं खुला। आप इसे डाउनलोड कर सकते हैं।"));
            }
        });
    }

    private void download() {
        try {
            String destination = Uri.parse(url).buildUpon().clearQuery()
                .appendQueryParameter("id", Uri.parse(url).getQueryParameter("id")).build().toString();
            DownloadManager.Request request = new DownloadManager.Request(Uri.parse(destination));
            String cookie = CookieManager.getInstance().getCookie(destination);
            if (cookie != null) request.addRequestHeader("Cookie", cookie);
            if (agent != null) request.addRequestHeader("User-Agent", agent);
            String safe = name.replaceAll("[^a-zA-Z0-9._-]", "_");
            if (safe.isEmpty()) safe = "document";
            safe = safe.substring(0, Math.min(120, safe.length()));
            request.setTitle(name).setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                .setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, System.currentTimeMillis() + "-" + safe);
            if (mime != null) request.setMimeType(mime);
            ((DownloadManager)getSystemService(DOWNLOAD_SERVICE)).enqueue(request);
            Toast.makeText(this, t("Download started.", "डाउनलोड शुरू हुआ।"), Toast.LENGTH_LONG).show();
        } catch (Exception e) { Toast.makeText(this, t("Download could not start. Please try again.", "डाउनलोड शुरू नहीं हुआ। फिर कोशिश करें।"), Toast.LENGTH_LONG).show(); }
    }
    private void cleanup() {
        if (renderer != null) { renderer.close(); renderer = null; }
        if (file != null) { file.delete(); file = null; }
    }
    @Override protected void onSaveInstanceState(Bundle state) {
        state.putInt("page", page); state.putFloat("zoom", zoom); super.onSaveInstanceState(state);
    }
    @Override protected void onDestroy() {
        closed = true;
        if (image != null) image.setImageDrawable(null);
        io.execute(this::cleanup); io.shutdown(); super.onDestroy();
    }
}
