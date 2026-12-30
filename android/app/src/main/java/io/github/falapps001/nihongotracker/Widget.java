package io.github.falapps001.nihongotracker;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;

/** Widget 2×2: jumlah review, streak, rencana, dan daftar chapter yang bisa digulir. */
public class Widget extends AppWidgetProvider {

    /** Android membatasi ukuran isi widget; jumlah di kepala widget tetap lengkap */
    private static final int MAX = 100;

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        Engine.refresh(c);
        SyncJob.periodic(c);
    }

    static void update(Context c, Day d) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, Widget.class));
        if (ids.length > 0) m.updateAppWidget(ids, build(c, d));
    }

    static RemoteViews build(Context c, Day d) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);
        v.setTextViewText(R.id.count, String.valueOf(d.due.size()));
        v.setTextViewText(R.id.streak, "🔥 " + d.streak);
        v.setTextViewText(R.id.sub, d.empty ? c.getString(R.string.app_name) : d.sub);
        v.setTextViewText(R.id.none, d.empty ? "Open the app to start." : "Nothing to review today.");
        v.setOnClickPendingIntent(R.id.head, PendingIntent.getActivity(c, 3, Engine.open(c, ""), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        RemoteViews.RemoteCollectionItems.Builder b = new RemoteViews.RemoteCollectionItems.Builder().setHasStableIds(true).setViewTypeCount(1);
        for (Day.Card x : d.due.subList(0, Math.min(MAX, d.due.size()))) {
            RemoteViews r = new RemoteViews(c.getPackageName(), R.layout.widget_row);
            // "Ch 5" tidak terpisah di dua baris
            r.setTextViewText(R.id.name, x.name.replaceFirst("Ch (?=\\d+$)", "Ch\u00a0"));
            r.setColor(R.id.dot, "setColorFilter", "good".equals(x.color) ? R.color.good : "mid".equals(x.color) ? R.color.mid : R.color.bad);
            r.setContentDescription(R.id.row, "Review " + x.name + ", " + x.score);
            r.setOnClickFillInIntent(R.id.row, new Intent().putExtra("key", x.key));
            b.addItem(x.key.hashCode(), r);
        }
        v.setRemoteAdapter(R.id.list, b.build());
        v.setEmptyView(R.id.list, R.id.none);
        // MUTABLE: Android mengisi chapter yang diketuk; tujuannya tetap MainActivity
        v.setPendingIntentTemplate(R.id.list, PendingIntent.getActivity(c, 4, Engine.open(c, ""), PendingIntent.FLAG_MUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        return v;
    }
}
