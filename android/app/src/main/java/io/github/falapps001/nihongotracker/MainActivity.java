package io.github.falapps001.nihongotracker;

import android.app.NotificationManager;
import android.content.Intent;
import android.os.Bundle;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

public class MainActivity extends BridgeActivity {

    /** permintaan dari widget atau notifikasi; diambil sekali oleh native.js */
    static Intent route;

    @Override
    public void onCreate(Bundle saved) {
        SyncJob.close(); // dua halaman tidak boleh menulis data bersamaan
        registerPlugin(NativePlugin.class);
        super.onCreate(saved);
        if (saved == null) take(getIntent());
        // Android kadang menutup mesin web saat memori penuh: muat ulang, jangan sampai aplikasinya ikut tertutup
        getBridge().addWebViewListener(new WebViewListener() {
            @Override
            public boolean onRenderProcessGone(WebView w, RenderProcessGoneDetail d) {
                recreate();
                return true;
            }
        });
        // Back: tutup form, lalu ke Today, lalu aplikasi disembunyikan (lihat back di app.js)
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                getBridge().getWebView().evaluateJavascript("!!(window.ntBack && ntBack())", r -> {
                    if (!"true".equals(r)) moveTaskToBack(true);
                });
            }
        });
    }

    @Override
    protected void onNewIntent(Intent in) {
        super.onNewIntent(in);
        take(in);
        if (NativePlugin.now != null) NativePlugin.now.tell("route");
    }

    private void take(Intent in) {
        if (in == null || !in.hasExtra("key")) return;
        route = in;
        getSystemService(NotificationManager.class).cancel(1);
    }
}
