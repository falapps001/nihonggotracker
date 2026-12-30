package io.github.falapps001.nihongotracker;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.util.AtomicFile;
import android.util.Log;
import java.io.File;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZonedDateTime;
import org.json.JSONObject;

/** Salinan data milik Android, dan satu pintu untuk memperbarui widget, pengingat, dan alarm. */
final class Engine {

    static final String TAG = "NihongoTracker";
    private static final String CHANNEL = "reminder";

    private static AtomicFile file(Context c) {
        return new AtomicFile(new File(c.getFilesDir(), "state.json"));
    }

    static synchronized JSONObject load(Context c) {
        try {
            return new JSONObject(new String(file(c).readFully(), StandardCharsets.UTF_8));
        } catch (FileNotFoundException e) {
            return new JSONObject();
        } catch (Exception e) {
            Log.w(TAG, "state.json tidak terbaca", e);
            return new JSONObject();
        }
    }

    /** salinan baru dari app.js; data aslinya tetap di sana */
    static synchronized void save(Context c, String state) {
        AtomicFile a = file(c);
        FileOutputStream o = null;
        try {
            o = a.startWrite();
            o.write(state.getBytes(StandardCharsets.UTF_8));
            a.finishWrite(o);
        } catch (IOException e) {
            if (o != null) a.failWrite(o);
            Log.e(TAG, "gagal menyimpan", e);
        }
        refresh(c);
    }

    static void refresh(Context c) {
        JSONObject s = load(c);
        Widget.update(c, new Day(s, LocalDate.now()));
        AlarmManager am = c.getSystemService(AlarmManager.class);
        ZonedDateTime now = ZonedDateTime.now();
        // ganti hari: menunggu layar menyala, jadi hemat baterai
        am.set(AlarmManager.RTC, millis(now.toLocalDate().plusDays(1).atStartOfDay(now.getZone())), alarm(c, "TICK"));
        JSONObject r = s.optJSONObject("reminder");
        if (r == null || !r.optBoolean("on")) am.cancel(alarm(c, "REMIND"));
        else am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, millis(next(now, LocalTime.parse(r.optString("time", "19:00")))), alarm(c, "REMIND"));
    }

    static ZonedDateTime next(ZonedDateTime now, LocalTime at) {
        ZonedDateTime t = now.with(at).withSecond(0).withNano(0);
        return t.isAfter(now) ? t : now.plusDays(1).with(at).withSecond(0).withNano(0);
    }

    private static long millis(ZonedDateTime t) {
        return t.toInstant().toEpochMilli();
    }

    private static PendingIntent alarm(Context c, String action) {
        return PendingIntent.getBroadcast(c, 0, new Intent(c, Receiver.class).setAction(action), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    /** membuka aplikasi; key kosong = halaman utama, selain itu form review chapter tersebut */
    static Intent open(Context c, String key) {
        return new Intent(c, MainActivity.class).setAction("open").putExtra("key", key).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
    }

    // ---------- pengingat ----------
    static void remind(Context c) {
        JSONObject s = load(c), r = s.optJSONObject("reminder");
        if (r == null || !r.optBoolean("on")) return;
        Day d = new Day(s, LocalDate.now());
        String title = d.note(r.optBoolean("skip", true));
        if (title != null) c.getSystemService(NotificationManager.class).notify(1, build(c, d, title));
    }

    static Notification build(Context c, Day d, String title) {
        c.getSystemService(NotificationManager.class).createNotificationChannel(new NotificationChannel(CHANNEL, "Daily reminder", NotificationManager.IMPORTANCE_HIGH));
        Notification.Builder b = new Notification.Builder(c, CHANNEL).setSmallIcon(R.drawable.ic_note).setColor(c.getColor(R.color.icon_bg))
            .setContentTitle(title).setAutoCancel(true).setCategory(Notification.CATEGORY_REMINDER).setContentIntent(tap(c, 1, ""));
        if (!d.due.isEmpty()) {
            Day.Card x = d.due.get(0);
            b.setContentText("Start with " + x.name + " (" + x.score + ")");
            b.addAction(new Notification.Action.Builder(null, "Review now", tap(c, 2, x.key)).build());
        }
        return b.addAction(new Notification.Action.Builder(null, "Open app", tap(c, 1, "")).build()).build();
    }

    private static PendingIntent tap(Context c, int code, String key) {
        return PendingIntent.getActivity(c, code, open(c, key), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }
}
