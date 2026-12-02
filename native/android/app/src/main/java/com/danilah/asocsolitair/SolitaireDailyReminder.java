package com.danilah.asocsolitair;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import java.util.Calendar;
import java.util.Locale;
import java.util.UUID;
import org.json.JSONArray;
import org.json.JSONObject;

public final class SolitaireDailyReminder extends BroadcastReceiver {
    private static final String ACTION = "com.danilah.asocsolitair.DAILY_ALARM";
    private static final String ENTRY = "solitaire_daily_entry";
    private static final String CHANNEL = "solitaire-daily-v1";
    private static final int ID = 6701;
    private static final long WINDOW = 2 * 60 * 60 * 1000L;
    private record Reminder(String time, boolean completed) {}

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("solitaire_daily_notification_v1", Context.MODE_PRIVATE);
    }
    static boolean allowed(Context c) {
        if (!NotificationManagerCompat.from(c).areNotificationsEnabled()) return false;
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel channel = manager(c).getNotificationChannel(CHANNEL);
            if (channel != null && channel.getImportance() == NotificationManager.IMPORTANCE_NONE) return false;
        }
        return true;
    }
    private static NotificationManager manager(Context c) { return c.getSystemService(NotificationManager.class); }
    private static Calendar at(long now, String time) {
        Calendar day = Calendar.getInstance();
        day.setTimeInMillis(now);
        day.set(Calendar.HOUR_OF_DAY, Integer.parseInt(time.substring(0, 2)));
        day.set(Calendar.MINUTE, Integer.parseInt(time.substring(3)));
        day.set(Calendar.SECOND, 0); day.set(Calendar.MILLISECOND, 0);
        return day;
    }
    private static String day(long timestamp) {
        Calendar date = Calendar.getInstance();
        date.setTimeInMillis(timestamp);
        return String.format(Locale.ROOT, "%04d-%02d-%02d", date.get(Calendar.YEAR), date.get(Calendar.MONTH)+1, date.get(Calendar.DAY_OF_MONTH));
    }
    private static Reminder read(String raw, String today) {
        if (raw == null || !raw.contains("\"dailyReminder\"")) return null;
        try {
            JSONObject save = new JSONObject(raw);
            if (save.optInt("schema", 0) != 1 || save.optInt("rulesVersion", 0) != 3 ||
                save.optInt("contentVersion", 0) < 7 || save.optInt("contentVersion", 0) > 8) return null;
            JSONObject settings = save.getJSONObject("dailyReminder");
            String time = settings.getString("time");
            if (!Boolean.TRUE.equals(settings.opt("enabled")) || !time.matches("(?:[01][0-9]|2[0-3]):[0-5][0-9]")) return null;
            JSONObject meta = save.getJSONObject("meta");
            if (meta.optInt("version") != 1) return null;
            JSONArray completed = meta.getJSONArray("dailyDates");
            if (!dailyAvailable(save, completed)) return null;
            for (int i = 0; i < completed.length(); i++) if (today.equals(completed.optString(i))) return new Reminder(time, true);
            return new Reminder(time, false);
        } catch (Exception ignored) { return null; }
    }
    // The receiver can run without the WebView. Use the committed progression
    // and the same legacy unlock rules as dailyModeAvailable in progression.ts.
    private static boolean dailyAvailable(JSONObject save, JSONArray dailyDates) {
        JSONObject active = save.optJSONObject("attempt");
        JSONObject parked = save.optJSONObject("parked");
        if (dailyDates.length() > 0 || active != null && active.optJSONObject("daily") != null ||
            parked != null && parked.optJSONObject("daily") != null) return true;
        JSONObject schedule = save.optJSONObject("unlockSchedule");
        int required = schedule == null || schedule.optBoolean("legacyDaily") ? 2 : 5;
        JSONObject platform = save.optJSONObject("platform");
        JSONArray completed = platform == null ? null : platform.optJSONArray("completedCampaign");
        if (completed == null) return false;
        for (int level = 1; level <= required; level++) {
            String expected = String.format(Locale.ROOT, "campaign-%03d", level);
            boolean found = false;
            for (int i = 0; i < completed.length(); i++) {
                if (expected.equals(completed.optString(i))) { found = true; break; }
            }
            if (!found) return false;
        }
        return true;
    }
    private static Intent alarm(Context c) { return new Intent(c, SolitaireDailyReminder.class).setAction(ACTION); }
    private static void cancelDisplayed(Context c) {
        manager(c).cancel(ID);
        prefs(c).edit().remove("entry").apply();
    }
    static String reconcile(Context c, String raw, Intent trigger) {
        try {
            AlarmManager alarms = c.getSystemService(AlarmManager.class);
            long now = System.currentTimeMillis();
            String today = day(now);
            Reminder reminder = read(raw, today);
            SharedPreferences state = prefs(c);
            if (trigger != null && !ACTION.equals(trigger.getAction())) {
                state.edit().remove("due").apply();
                cancelDisplayed(c);
            }
            if (reminder == null || !allowed(c)) {
                PendingIntent existing = PendingIntent.getBroadcast(c, ID, alarm(c), PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE);
                if (existing != null) { alarms.cancel(existing); existing.cancel(); }
                state.edit().remove("due").apply();
                cancelDisplayed(c);
                return "not_scheduled";
            }
            Calendar next = at(now, reminder.time());
            if (reminder.completed()) cancelDisplayed(c);
            if (trigger != null && ACTION.equals(trigger.getAction()) && trigger.getLongExtra("due", -1) == next.getTimeInMillis()) {
                long delay = now - next.getTimeInMillis();
                if (!reminder.completed() && delay >= 0 && delay <= WINDOW && !MainActivity.appForeground &&
                    !SolitaireEngagementPlugin.externalWindow && !SolitaireAdsPlugin.fullscreenActive &&
                    today.compareTo(state.getString("delivered", "")) > 0) notifyDaily(c, state, today);
                state.edit().remove("due").apply();
            }
            long priorDue = state.getLong("due", -1);
            long todayDue = next.getTimeInMillis();
            if (!reminder.completed() && priorDue == todayDue && now >= todayDue && now - todayDue <= WINDOW) return "already_scheduled";
            if (reminder.completed() || todayDue <= now) {
                next.add(Calendar.DAY_OF_YEAR, 1);
                next = at(next.getTimeInMillis(), reminder.time());
            }
            long due = next.getTimeInMillis();
            if (priorDue == due) return "already_scheduled";
            PendingIntent alarm = PendingIntent.getBroadcast(c, ID, alarm(c).putExtra("due", due),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, due, alarm);
            state.edit().putLong("due", due).apply();
            return "scheduled";
        } catch (RuntimeException ignored) { return "failed"; }
    }
    private static void notifyDaily(Context c, SharedPreferences prefs, String day) {
        if (Build.VERSION.SDK_INT >= 26) manager(c).createNotificationChannel(
            new NotificationChannel(CHANNEL, "Ежедневный уровень", NotificationManager.IMPORTANCE_DEFAULT));
        if (!allowed(c)) return;
        String token = UUID.randomUUID().toString();
        if (!prefs.edit().putString("delivered", day).putString("entry", token).commit()) return;
        Intent open = new Intent(c, MainActivity.class).setAction(Intent.ACTION_MAIN).putExtra(ENTRY, token)
            .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent entry = PendingIntent.getActivity(c, ID, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        String text = day.hashCode() % 2 == 0 ? "На сегодня осталась ежедневная раздача." : "Откройте ежедневную раздачу на сегодня.";
        manager(c).notify(ID, new NotificationCompat.Builder(c, CHANNEL).setSmallIcon(R.drawable.asoc_icon_legacy)
            .setContentTitle("Ежедневный уровень").setContentText(text).setContentIntent(entry).setAutoCancel(true).build());
    }
    static boolean takeEntry(Context c, Intent intent) {
        if (intent == null) return false;
        String token = intent.getStringExtra(ENTRY);
        intent.removeExtra(ENTRY);
        SharedPreferences state = prefs(c);
        if (token == null || !token.equals(state.getString("entry", ""))) return false;
        if (!state.edit().remove("entry").commit()) return false;
        manager(c).cancel(ID);
        return true;
    }
    @Override public void onReceive(Context context, Intent intent) {
        PendingResult result = goAsync();
        SolitaireStoragePlugin.reconcileReminder(context, intent, result::finish);
    }
}
