package com.danilah.asocsolitair;

import android.app.Notification;
import android.app.NotificationManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.SystemClock;
import android.service.notification.StatusBarNotification;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.util.Arrays;
import java.util.List;
import java.util.TimeZone;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;
import static org.junit.Assert.*;

@RunWith(AndroidJUnit4.class)
public final class NotificationDeliveryTest {
    private JSONObject fact(String reason, String target, String route, String category, long now, long expires) throws Exception {
        String key = reason + ":" + target;
        return new JSONObject().put("reason", reason).put("target", target).put("key", key).put("dedup", key)
            .put("route", route).put("category", category).put("priority", 100).put("available", now).put("expires", expires);
    }

    private StatusBarNotification active(NotificationManager manager, int id) {
        return Arrays.stream(manager.getActiveNotifications()).filter(row -> row.getId() == id).findFirst().orElse(null);
    }

    @Test public void observedDeviceExpiresRealDailyAndTreasurePostsWithoutOpeningGame() throws Exception {
        Context app = InstrumentationRegistry.getInstrumentation().getTargetContext();
        NotificationManager manager = app.getSystemService(NotificationManager.class);
        SharedPreferences state = app.getSharedPreferences("notification-expiry-probe", Context.MODE_PRIVATE);
        int first = 17800;
        assertTrue(manager.areNotificationsEnabled());
        assertTrue(state.edit().clear().putInt("nextId", first).commit());
        try {
            long now = System.currentTimeMillis(), expires = now + 12_000;
            JSONArray facts = new JSONArray()
                .put(fact("daily.new", "2026-12-08", "daily", "daily", now, expires))
                .put(fact("treasure.expiry", "1796601600000:s0", "treasure", "timed", now, expires));
            JSONObject projection = new JSONObject().put("version", 1).put("revision", 1).put("observed", now)
                .put("lastPlay", 0).put("enabled", true).put("sound", false).put("facts", facts).put("activity", new JSONArray());
            JSONObject save = new JSONObject().put("schema", 1).put("revision", 1).put("notificationProjection", projection);
            var readProjection = SolitaireNotifications.class.getDeclaredMethod("projection", String.class, long.class, TimeZone.class);
            readProjection.setAccessible(true);
            Object parsed = readProjection.invoke(null, save.toString(), now, TimeZone.getTimeZone("UTC"));
            assertNotNull(parsed);
            var readFacts = parsed.getClass().getDeclaredMethod("facts");
            readFacts.setAccessible(true);
            List<?> candidates = (List<?>) readFacts.invoke(parsed);
            var post = SolitaireNotifications.class.getDeclaredMethod("post", Context.class, SharedPreferences.class,
                JSONArray.class, parsed.getClass(), candidates.get(0).getClass(), long.class);
            post.setAccessible(true);
            JSONArray history = new JSONArray();
            for (Object candidate : candidates)
                assertEquals(true, post.invoke(null, app, state, history, parsed, candidate, System.currentTimeMillis()));
            long visibilityLimit = SystemClock.elapsedRealtime() + 5_000;
            while (SystemClock.elapsedRealtime() < visibilityLimit && (active(manager, first) == null || active(manager, first + 1) == null))
                SystemClock.sleep(50);
            for (int id = first; id <= first + 1; id++) {
                StatusBarNotification row = active(manager, id);
                assertNotNull("System posted " + id, row);
                Notification notification = row.getNotification();
                assertTrue(notification.getTimeoutAfter() > 0 && notification.getTimeoutAfter() <= 12_000);
                assertNotNull(notification.extras.getCharSequence(Notification.EXTRA_TITLE));
                assertNotNull(notification.getLargeIcon());
            }
            long cleanupLimit = SystemClock.elapsedRealtime() + 22_000;
            while (SystemClock.elapsedRealtime() < cleanupLimit && (active(manager, first) != null || active(manager, first + 1) != null))
                SystemClock.sleep(100);
            assertNull(active(manager, first));
            assertNull(active(manager, first + 1));
            JSONArray retained = new JSONArray(state.getString("history", "[]"));
            assertEquals(2, retained.length());
            for (int i = 0; i < retained.length(); i++) assertEquals("posted", retained.getJSONObject(i).getString("state"));
        } finally {
            manager.cancel(first);
            manager.cancel(first + 1);
            state.edit().clear().commit();
        }
    }
}
