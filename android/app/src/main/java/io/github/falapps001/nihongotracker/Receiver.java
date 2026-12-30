package io.github.falapps001.nihongotracker;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Alarm pengingat, ganti hari, HP baru menyala, aplikasi diperbarui, dan jam atau zona waktu diubah. */
public class Receiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context c, Intent in) {
        if ("REMIND".equals(in.getAction())) Engine.remind(c);
        Engine.refresh(c);
        SyncJob.periodic(c);
    }
}
