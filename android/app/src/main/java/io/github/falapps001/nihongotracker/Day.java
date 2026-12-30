package io.github.falapps001.nihongotracker;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/** Isi widget dan pengingat untuk satu tanggal, diambil dari salinan yang dikirim androidState() di app.js. */
final class Day {

    static final class Card {
        String key, name, score, color;
    }

    /** sudah terurut: yang terlemah dulu */
    final List<Card> due = new ArrayList<>();
    final boolean empty, off;
    final int left, streak;
    final String sub;

    Day(JSONObject state, LocalDate today) {
        JSONArray cards = state.optJSONArray("cards"), days = state.optJSONArray("days");
        String t = today.toString();
        for (int i = 0; cards != null && i < cards.length(); i++) {
            JSONObject c = cards.optJSONObject(i);
            if (c.optString("due").compareTo(t) > 0) continue;
            Card x = new Card();
            x.key = c.optString("key");
            x.name = c.optString("name");
            x.score = c.optString("score");
            x.color = c.optString("color");
            due.add(x);
        }
        // lebih dari 14 hari tidak dibuka: pakai hari terakhir yang ada
        JSONObject d = null;
        for (int i = 0; days != null && i < days.length(); i++) if (d == null || days.optJSONObject(i).optString("d").compareTo(t) <= 0) d = days.optJSONObject(i);
        empty = d == null;
        if (empty) d = new JSONObject();
        String until = d.optString("off"), exam = d.optString("exam");
        int done = d.optInt("done"), total = d.optInt("total");
        off = !until.isEmpty();
        left = total - done;
        streak = d.optInt("streak");
        long days2exam = exam.isEmpty() ? -1 : ChronoUnit.DAYS.between(today, LocalDate.parse(exam));
        sub = d.optString("level") + " · " + (off ? "On a break until " + until : total == 0 ? "Plan done ✓" : "Plan " + done + "/" + total + (left == 0 ? " ✓" : ""))
            + (days2exam < 0 ? "" : " · " + days2exam + "d left");
    }

    /** judul pengingat, atau null bila hari ini tidak perlu diingatkan */
    String note(boolean skipWhenDone) {
        if (empty || off) return null;
        if (due.isEmpty() && left <= 0) return skipWhenDone ? null : "All done for today ✓";
        String a = due.isEmpty() ? "" : due.size() + " to review", b = left <= 0 ? "" : left + " new in plan";
        return a + (a.isEmpty() || b.isEmpty() ? "" : ", ") + b;
    }
}
