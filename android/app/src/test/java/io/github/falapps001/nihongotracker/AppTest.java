package io.github.falapps001.nihongotracker;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import android.app.AlarmManager;
import android.app.Notification;
import android.appwidget.AppWidgetHostView;
import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.os.Build;
import android.os.Looper;
import android.view.View;
import android.widget.ListView;
import java.io.File;
import java.io.FileOutputStream;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZonedDateTime;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.Shadows;
import org.robolectric.annotation.GraphicsMode;

/** Isi dan tampilan widget, isi pengingat, dan jam alarm. Gambar widget ada di android/app/build/renders. */
@RunWith(RobolectricTestRunner.class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
public class AppTest {

    private static final String STATE = "{'cards':["
        + "{'key':'a:3','name':'N3 Kanji · Ch 3','score':'Forgot','color':'bad','due':'2027-01-01'},"
        + "{'key':'b:12','name':'Minna no Nihongo II · Ch 32','score':'Okay','color':'mid','due':'2027-01-02'},"
        + "{'key':'c:1','name':'N3 Kotoba · Ch 1','score':'Good','color':'good','due':'2027-01-02'},"
        + "{'key':'d:7','name':'N3 Bunpou · Ch 7','score':'Good','color':'good','due':'2027-01-03'}],"
        + "'days':[{'d':'2027-01-02','level':'N3','done':1,'total':3,'streak':12,'exam':'2027-07-04','off':''},"
        + "{'d':'2027-01-03','level':'N3','done':0,'total':3,'streak':12,'exam':'2027-07-04','off':''},"
        + "{'d':'2027-01-04','level':'N3','done':0,'total':0,'streak':0,'exam':'','off':'Fri 8 Jan'}]}";

    private static Day day(String state, String date) throws Exception {
        return new Day(new JSONObject(state.replace('\'', '"')), LocalDate.parse(date));
    }

    @Test
    public void isi() throws Exception {
        Day d = day(STATE, "2027-01-02");
        assertEquals(3, d.due.size());
        assertEquals("N3 · Plan 1/3 · 183d left", d.sub);
        assertEquals("3 to review, 2 new in plan", d.note(true));
        // ganti hari tanpa membuka aplikasi
        assertEquals("4 to review, 3 new in plan", day(STATE, "2027-01-03").note(true));
        assertEquals("N3 · On a break until Fri 8 Jan", day(STATE, "2027-01-04").sub);
        assertNull(day(STATE, "2027-01-04").note(false));
        // lama tidak dibuka, dan sebelum aplikasi pernah dibuka
        assertEquals(4, day(STATE, "2027-03-01").due.size());
        assertTrue(day("{}", "2027-01-02").empty);
        assertNull(day("{}", "2027-01-02").note(false));
        Day done = day("{'cards':[],'days':[{'d':'2027-01-02','level':'N3','done':2,'total':2}]}", "2027-01-02");
        assertEquals("N3 · Plan 2/2 ✓", done.sub);
        assertNull(done.note(true));
        assertEquals("All done for today ✓", done.note(false));
    }

    @Test
    public void jam() {
        ZonedDateTime t = ZonedDateTime.parse("2027-01-31T19:00:00+07:00[Asia/Jakarta]");
        assertEquals("2027-01-31T19:00", Engine.next(t.minusSeconds(1), LocalTime.of(19, 0)).toLocalDateTime().toString());
        assertEquals("2027-02-01T19:00", Engine.next(t, LocalTime.of(19, 0)).toLocalDateTime().toString());
        assertEquals("2027-02-01T06:15", Engine.next(t, LocalTime.of(6, 15)).toLocalDateTime().toString());
    }

    @Test
    public void alarm() {
        Context c = RuntimeEnvironment.getApplication();
        AlarmManager am = c.getSystemService(AlarmManager.class);
        Engine.save(c, "{\"reminder\":{\"on\":true,\"time\":\"19:00\",\"skip\":true}}");
        assertEquals(2, Shadows.shadowOf(am).getScheduledAlarms().size());
        Engine.save(c, "{\"reminder\":{\"on\":false,\"time\":\"19:00\",\"skip\":true}}");
        assertEquals(1, Shadows.shadowOf(am).getScheduledAlarms().size()); // tinggal ganti hari
    }

    @Test
    public void syncLatarBelakang() {
        Context c = RuntimeEnvironment.getApplication();
        SyncJob job = Robolectric.buildService(SyncJob.class).create().get();
        Engine.save(c, "{\"account\":false}");
        assertFalse("tanpa akun tidak perlu sync", job.onStartJob(null));
        Engine.save(c, "{\"account\":true}");
        assertTrue(job.onStartJob(null));
        assertEquals("https://localhost/index.html", Shadows.shadowOf(SyncJob.web).getLastLoadedUrl());
        new SyncJob.Page(c).push("{\"account\":true,\"cards\":[]}");
        assertTrue(Engine.load(c).has("cards"));
        SyncJob.close();
        assertNull(SyncJob.web);
    }

    @Test
    public void notifikasi() throws Exception {
        Context c = RuntimeEnvironment.getApplication();
        Day d = day(STATE, "2027-01-02");
        Notification n = Engine.build(c, d, d.note(true));
        assertEquals("Start with N3 Kanji · Ch 3 (Forgot)", n.extras.getCharSequence(Notification.EXTRA_TEXT).toString());
        assertEquals(2, n.actions.length);
        assertEquals("a:3", Shadows.shadowOf(n.actions[0].actionIntent).getSavedIntent().getStringExtra("key"));
        assertEquals("", Shadows.shadowOf(n.contentIntent).getSavedIntent().getStringExtra("key"));
    }

    @Test
    public void widget() throws Exception {
        for (String mode : new String[] { "notnight", "night" }) {
            RuntimeEnvironment.setQualifiers("w411dp-h891dp-" + mode + "-420dpi");
            Context c = RuntimeEnvironment.getApplication();
            ListView l = draw(c, day(STATE, "2027-01-02"), mode).findViewById(R.id.list);
            assertEquals(3, l.getAdapter().getCount());
            assertTrue("baris terlalu pendek", l.getChildAt(0).getHeight() / c.getResources().getDisplayMetrics().density >= 44);
            assertFalse(draw(c, day("{}", "2027-01-02"), mode + "-kosong").findViewById(R.id.none).getVisibility() != View.VISIBLE);
            assertNotNull(draw(c, day(STATE, "2027-01-04"), mode + "-libur"));
        }
    }

    private static View draw(Context c, Day d, String name) throws Exception {
        AppWidgetHostView host = new AppWidgetHostView(c);
        host.addView(Widget.build(c, d).apply(c, host));
        Shadows.shadowOf(Looper.getMainLooper()).idle();
        int px = View.MeasureSpec.makeMeasureSpec(Math.round(165 * c.getResources().getDisplayMetrics().density), View.MeasureSpec.EXACTLY);
        host.measure(px, px);
        host.layout(0, 0, host.getMeasuredWidth(), host.getMeasuredHeight());
        Bitmap b = Bitmap.createBitmap(host.getWidth(), host.getHeight(), Bitmap.Config.ARGB_8888);
        Canvas k = new Canvas(b);
        k.drawColor(0xff7799bb);
        host.draw(k);
        File dir = new File("build/renders");
        dir.mkdirs();
        try (FileOutputStream o = new FileOutputStream(new File(dir, Build.VERSION.SDK_INT + "-" + name + ".png"))) {
            b.compress(Bitmap.CompressFormat.PNG, 100, o);
        }
        return host;
    }
}
