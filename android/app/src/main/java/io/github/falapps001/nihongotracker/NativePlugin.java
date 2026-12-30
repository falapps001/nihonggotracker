package io.github.falapps001.nihongotracker;

import android.Manifest;
import android.app.NotificationManager;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Environment;
import android.os.PowerManager;
import android.provider.MediaStore;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/** Sisi Android dari native.js. */
@CapacitorPlugin(name = "NihongoNative")
public class NativePlugin extends Plugin {

    /** null bila aplikasi tidak sedang terbuka */
    static volatile NativePlugin now;

    @Override
    public void load() {
        now = this;
        SyncJob.periodic(getContext());
    }

    @Override
    protected void handleOnDestroy() {
        if (now == this) now = null;
    }

    @Override
    protected void handleOnResume() {
        tell("resume");
    }

    void tell(String event) {
        notifyListeners(event, new JSObject());
    }

    @PluginMethod
    public void push(PluginCall call) {
        Engine.save(getContext(), call.getString("state", "{}"));
        call.resolve();
    }

    @PluginMethod
    public void route(PluginCall call) {
        Intent in = MainActivity.route;
        MainActivity.route = null;
        JSObject o = new JSObject();
        o.put("open", in != null);
        if (in != null) o.put("key", in.getStringExtra("key"));
        call.resolve(o);
    }

    @PluginMethod
    public void saveDoc(PluginCall call) {
        ContentResolver r = getContext().getContentResolver();
        Uri u = null;
        try {
            ContentValues v = new ContentValues();
            v.put(MediaStore.MediaColumns.DISPLAY_NAME, call.getString("name"));
            v.put(MediaStore.MediaColumns.MIME_TYPE, call.getString("mime"));
            v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOCUMENTS + "/Nihongo Tracker");
            u = r.insert(MediaStore.Files.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY), v);
            if (u == null) throw new IOException("folder tidak bisa dibuka");
            try (OutputStream o = r.openOutputStream(u)) {
                o.write(call.getString("text", "").getBytes(StandardCharsets.UTF_8));
            }
            call.resolve();
        } catch (Exception e) {
            if (u != null) r.delete(u, null, null); // jangan tinggalkan berkas separuh
            call.reject("Could not save the file", e);
        }
    }

    @PluginMethod
    public void status(PluginCall call) {
        Context c = getContext();
        JSObject o = new JSObject();
        o.put("notif", c.getSystemService(NotificationManager.class).areNotificationsEnabled());
        o.put("battery", c.getSystemService(PowerManager.class).isIgnoringBatteryOptimizations(c.getPackageName()));
        call.resolve(o);
    }

    @PluginMethod
    public void fix(PluginCall call) {
        Context c = getContext();
        if ("battery".equals(call.getString("what"))) {
            getActivity().startActivity(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + c.getPackageName())));
        } else {
            boolean asked = c.getSharedPreferences("ui", 0).getBoolean("asked", false);
            c.getSharedPreferences("ui", 0).edit().putBoolean("asked", true).apply();
            // setelah ditolak, Android tidak menampilkan pertanyaannya lagi: buka halaman pengaturannya
            if (!asked) getActivity().requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, 1);
            else getActivity().startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, c.getPackageName()));
        }
        call.resolve();
    }
}
