package io.github.falapps001.nihongotracker;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.IOException;

/**
 * Sync tiap jam saat aplikasi tertutup, supaya catatan dari iPad atau laptop ikut terhitung di widget.
 * Halaman aplikasi yang sama dibuka tanpa layar, jadi aturan sync dan jadwal hanya ada di app.js dan sync.js.
 */
public class SyncJob extends JobService {

    private static final Handler main = new Handler(Looper.getMainLooper());
    private static final long LIMIT = 60_000;
    private static WebView web;
    private static Runnable end;

    static void periodic(Context c) {
        JobScheduler j = c.getSystemService(JobScheduler.class);
        if (j.getPendingJob(1) == null) j.schedule(new JobInfo.Builder(1, new ComponentName(c, SyncJob.class))
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPeriodic(3_600_000).setPersisted(true).build());
    }

    @Override
    public boolean onStartJob(JobParameters p) {
        if (!Engine.load(this).optBoolean("account")) return false;
        end = () -> jobFinished(p, false);
        NativePlugin open = NativePlugin.now;
        if (open != null) { // aplikasi masih ada di latar belakang: ia yang sync
            open.tell("sync");
            main.postDelayed(SyncJob::close, LIMIT / 3);
            return true;
        }
        web = new WebView(getApplicationContext());
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.addJavascriptInterface(new Page(getApplicationContext()), "NihongoBg");
        web.setWebViewClient(new Files());
        web.loadUrl("https://localhost/index.html"); // alamat yang sama dengan Capacitor, jadi datanya juga sama
        main.postDelayed(SyncJob::close, LIMIT);
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters p) {
        end = null;
        close();
        return false;
    }

    /** hanya dari main thread */
    static void close() {
        main.removeCallbacksAndMessages(null);
        if (web != null) web.destroy();
        web = null;
        Runnable e = end;
        end = null;
        if (e != null) e.run();
    }

    public static final class Page {

        private final Context c;

        Page(Context c) {
            this.c = c;
        }

        @JavascriptInterface
        public void push(String state) {
            Engine.save(c, state);
        }

        @JavascriptInterface
        public void done() {
            Log.i(Engine.TAG, "sync di latar belakang selesai");
            main.post(SyncJob::close);
        }
    }

    /** berkas aplikasi dari dalam APK; alamat lain (Firebase) lewat jaringan */
    private static final class Files extends WebViewClient {

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            if (!"localhost".equals(r.getUrl().getAuthority())) return null;
            String path = r.getUrl().getPath();
            try {
                return new WebResourceResponse(type(path), "utf-8", v.getContext().getAssets().open("public" + path));
            } catch (IOException e) {
                return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, new ByteArrayInputStream(new byte[0]));
            }
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            return true;
        }

        @Override
        public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
            main.post(SyncJob::close);
            return true;
        }
    }

    static String type(String path) {
        return path.endsWith(".js") ? "text/javascript" : path.endsWith(".css") ? "text/css" : path.endsWith(".html") ? "text/html"
            : path.endsWith(".svg") ? "image/svg+xml" : path.endsWith(".png") ? "image/png" : path.endsWith(".woff2") ? "font/woff2" : "application/octet-stream";
    }
}
