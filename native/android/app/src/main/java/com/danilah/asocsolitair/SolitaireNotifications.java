package com.danilah.asocsolitair;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Rect;
import android.graphics.RectF;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import android.os.SystemClock;
import android.provider.Settings;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.text.Normalizer;
import java.io.ByteArrayOutputStream;
import java.util.Arrays;
import java.util.Collections;
import java.util.TimeZone;
import java.util.stream.Collectors;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.HashSet;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONObject;

final class SolitaireNotifications {
    static final String ALARM = "com.danilah.asocsolitair.NOTIFICATION_ALARM";
    private static final String ENTRY = "solitaire_notification_entry";
    private static final int ALARM_ID = 6710;
    private static final int MAX_HISTORY = 128;
    private static final String EXPIRE = "@expiry";
    private static final String DAILY = "solitaire-daily-v1", TREASURE = "solitaire-treasure-v1";
    private static final String REWARDS = "solitaire-rewards-v1", RETURN = "solitaire-return-v1";
    private static final Set<String> CHANNELS = new HashSet<>(Arrays.asList(DAILY, TREASURE, REWARDS, RETURN));
    private static final Set<String> ROUTES = new HashSet<>(Arrays.asList("daily", "bonus", "tasks", "treasure", "treasure-archive",
        "streak", "collection", "workshop", "resume", "return", "gift", "lives"));
    private static final Pattern FIELD = Pattern.compile(Pattern.quote("{") + "([A-Za-z][A-Za-z0-9_]*)" + Pattern.quote("}"));
    private static JSONObject catalog;

    private record Fact(NotificationPlanner.Candidate candidate, String route, String target, String art,
                        JSONObject values, int forecastTier, long entryExpires, boolean delivery) {}
    private record GiftClock(long boot, long elapsed, long lastClaim, boolean outstandingOrClaimed) {}
    private record Projection(long observed, long lastPlay, boolean enabled, boolean sound, List<Fact> facts,
                              List<NotificationPlanner.ActivityBin> bins, GiftClock giftClock) {}
    private record Copy(String template, String creative, String title, String body, String titleDigest, String bodyDigest,
                        String provider, String tone, String locale, int version, boolean giftForecast) {}

    private SolitaireNotifications() {}

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("solitaire_notifications_v1", Context.MODE_PRIVATE);
    }
    private static NotificationManager manager(Context c) { return c.getSystemService(NotificationManager.class); }
    static boolean permitted(Context c) { return NotificationManagerCompat.from(c).areNotificationsEnabled(); }
    static boolean replacesLegacy(String raw) {
        return raw != null && (raw.contains("\"notificationProjection\":") || raw.contains("\"notifications\":"));
    }

    private static Projection projection(String raw, long now, TimeZone zone) throws Exception {
        JSONObject save = new JSONObject(raw);
        JSONObject value = save.optJSONObject("notificationProjection");
        if (save.optInt("schema") != 1 || value == null || value.optInt("version") != 1 ||
            save.optLong("revision", -2) != value.optLong("revision", -1)) return null;
        long observed = value.getLong("observed"), lastPlay = value.getLong("lastPlay");
        if (observed <= 0 || observed > now || lastPlay < 0 || lastPlay > observed ||
            now - observed > 31 * NotificationPlanner.DAY) return null;
        JSONArray rows = value.getJSONArray("facts"), activity = value.getJSONArray("activity");
        if (rows.length() > 96 || activity.length() > 14) return null;
        List<Fact> facts = new ArrayList<>();
        Set<String> keys = new HashSet<>();
        for (int i = 0; i < rows.length(); i++) {
            JSONObject row = rows.getJSONObject(i);
            String route = row.getString("route"), target = row.getString("target"), reason = row.getString("reason");
            String key = reason + ":" + target, dedup = row.getString("dedup");
            if (!ROUTES.contains(route) || !target.matches("[A-Za-z0-9:_-]{1,160}") ||
                !dedup.matches("[A-Za-z0-9_.:-]{1,200}") || !reason.matches("[a-z][a-z0-9.]{2,40}") || !key.equals(row.getString("key")) || !keys.add(key)) return null;
            String channel = switch (row.getString("category")) {
                case "daily" -> DAILY;
                case "timed" -> TREASURE;
                case "rewards" -> REWARDS;
                case "return" -> RETURN;
                default -> null;
            };
            if (channel == null) return null;
            int priority = row.getInt("priority");
            if (priority < 20 || priority > 110) return null;
            long start = row.getLong("available"), end = row.getLong("expires");
            String civilDay = row.has("civilDay") ? row.getString("civilDay") : null;
            if (civilDay != null && priority == 110) {
                start = NotificationPlanner.slotTime(civilDay, 0, zone);
                end = NotificationPlanner.slotTime(NotificationPlanner.addDays(civilDay, 1, zone), 0, zone);
            }
            if (start < 0 || end <= start || end > observed + 32 * NotificationPlanner.DAY) return null;
            long entryExpires = row.optLong("entryExpires", end);
            if (entryExpires < end || entryExpires > observed + 32 * NotificationPlanner.DAY ||
                entryExpires > end && !reason.equals("treasure.chest")) return null;
            facts.add(new Fact(new NotificationPlanner.Candidate(key, dedup, reason, channel, priority, start, end, civilDay,
                row.optBoolean("major"), row.optBoolean("repeat"), row.optBoolean("comeback")), route, target,
                row.optString("art"), row.optJSONObject("values"), row.optInt("forecastTier"), entryExpires, row.optBoolean("delivery", true)));
        }
        List<NotificationPlanner.ActivityBin> bins = new ArrayList<>();
        for (int i = 0; i < activity.length(); i++) {
            JSONObject row = activity.getJSONObject(i);
            bins.add(new NotificationPlanner.ActivityBin(row.getString("date"), row.getInt("bin")));
        }
        GiftClock giftClock = null;
        JSONObject settings = save.optJSONObject("notifications");
        JSONObject clock = settings == null ? null : settings.optJSONObject("playClock");
        JSONObject profile = save.optJSONObject("profile");
        JSONArray receipts = profile == null ? null : profile.optJSONArray("rewards");
        if (clock != null && receipts != null && settings.optLong("lastPlay") == lastPlay) {
            boolean hasRight = settings.optJSONObject("gift") != null || settings.optJSONObject("pendingGift") != null;
            for (int i = 0; !hasRight && i < receipts.length(); i++)
                hasRight = ("return-gift:1:" + lastPlay).equals(receipts.optString(i));
            giftClock = new GiftClock(clock.optLong("boot", -1), clock.optLong("elapsed", -1),
                settings.optLong("lastGiftClaimAt", -1), hasRight);
        }
        return new Projection(observed, lastPlay, value.getBoolean("enabled"), value.getBoolean("sound"), facts, bins, giftClock);
    }

    private static boolean canPromise(Context c, Projection current, Fact fact, long now) {
        return canPromiseAt(c, current, fact, now, now);
    }

    private static boolean canPromiseAt(Context c, Projection current, Fact fact, long now, long at) {
        GiftClock clock = current.giftClock();
        int tier = fact.forecastTier();
        if (clock == null || clock.outstandingOrClaimed() || clock.lastClaim() < 0 ||
            clock.lastClaim() > 0 && at - clock.lastClaim() < 30 * NotificationPlanner.DAY ||
            (tier != 7 && tier != 14 && tier != 30) ||
            !fact.candidate().reason().equals("return.d" + tier) ||
            current.lastPlay() <= 0 || !fact.target().equals(String.valueOf(current.lastPlay())) ||
            fact.candidate().available() - current.lastPlay() != tier * NotificationPlanner.DAY ||
            fact.candidate().expires() - fact.candidate().available() != NotificationPlanner.DAY ||
            now < current.lastPlay() || at < fact.candidate().available() || at >= fact.candidate().expires()) return false;
        try {
            int boot = Settings.Global.getInt(c.getContentResolver(), Settings.Global.BOOT_COUNT, -1);
            return NotificationPlanner.giftClockAgrees(at - current.lastPlay(), clock.boot(), clock.elapsed(),
                boot, SystemClock.elapsedRealtime() + (at - now));
        } catch (RuntimeException ignored) { return false; }
    }

    private static NotificationPlanner.Candidate planningCandidate(Context c, Projection current, Fact fact, long now) {
        NotificationPlanner.Candidate candidate = fact.candidate();
        long first = Math.max(candidate.available(), now);
        if (candidate.priority() == 20 && canPromiseAt(c, current, fact, now, first))
            return candidate.withPriority(85);
        return candidate;
    }

    private static String dispatchKey(String dedup) {
        // Code94 journal used a separate prefix for the same archived right.
        return dedup.startsWith("treasure.archive:") ?
            "treasure.chest:" + dedup.substring("treasure.archive:".length()) : dedup;
    }

    private static JSONArray history(SharedPreferences state) throws Exception {
        return new JSONArray(state.getString("history", "[]"));
    }

    private static List<NotificationPlanner.Dispatch> dispatches(JSONArray entries) throws Exception {
        List<NotificationPlanner.Dispatch> result = new ArrayList<>();
        for (int i = 0; i < entries.length(); i++) {
            JSONObject row = entries.getJSONObject(i);
            result.add(new NotificationPlanner.Dispatch(dispatchKey(row.optString("dedup", row.getString("key"))), row.getLong("at"),
                row.optBoolean("opened"), !row.optString("state").equals("failed")));
        }
        return result;
    }

    private static Fact find(Projection projection, String key) {
        for (Fact fact : projection.facts()) if (fact.candidate().key().equals(key)) return fact;
        return null;
    }

    private static Set<String> channels(Context c) {
        if (!permitted(c)) return Collections.emptySet();
        if (Build.VERSION.SDK_INT < 26) return CHANNELS;
        Set<String> result = new HashSet<>();
        for (String channel : CHANNELS) {
            NotificationChannel actual = manager(c).getNotificationChannel(channel);
            if (actual == null || actual.getImportance() != NotificationManager.IMPORTANCE_NONE) result.add(channel);
        }
        return result;
    }

    private static boolean blocked() {
        return MainActivity.appForeground || SolitaireEngagementPlugin.externalWindow || SolitaireAdsPlugin.fullscreenActive;
    }

    private static void event(SharedPreferences state, String action, String reason, Copy copy) {
        try {
            long sequence = state.getLong("eventSequence", 0) + 1;
            JSONArray rows = new JSONArray(state.getString("events", "[]"));
            JSONObject row = new JSONObject().put("sequence", sequence).put("action", action);
            if (!reason.isEmpty()) row.put("reason", reason);
            if (copy != null) {
                row.put("provider", copy.provider()).put("template", copy.template()).put("tone", copy.tone())
                    .put("version", copy.version());
                if (!copy.creative().isEmpty()) row.put("creative", copy.creative());
            }
            while (rows.length() >= 64) rows.remove(0);
            rows.put(row);
            state.edit().putLong("eventSequence", sequence).putString("events", rows.toString()).commit();
        } catch (Exception ignored) { /* Analytics failure cannot alter posting. */ }
    }

    static JSONArray events(Context c, long after) {
        JSONArray result = new JSONArray();
        try {
            JSONArray rows = new JSONArray(prefs(c).getString("events", "[]"));
            for (int i = 0; i < rows.length(); i++) {
                JSONObject row = rows.getJSONObject(i);
                if (row.optLong("sequence") > after) result.put(row);
            }
        } catch (Exception ignored) { /* No analytics output from a corrupt journal. */ }
        return result;
    }

    private static Intent alarm(Context c) {
        return new Intent(c, SolitaireDailyReminder.class).setAction(ALARM);
    }

    private static void cancelAlarm(Context c, SharedPreferences state) {
        if (state.contains("due")) event(state, "cancel", state.getString("dueReason", ""), null);
        clearAlarm(c, state);
    }

    private static void clearAlarm(Context c, SharedPreferences state) {
        PendingIntent old = PendingIntent.getBroadcast(c, ALARM_ID, alarm(c),
            PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE);
        if (old != null) {
            c.getSystemService(AlarmManager.class).cancel(old);
            old.cancel();
        }
        state.edit().remove("due").remove("dueKey").remove("dueReason").apply();
    }

    static void disable(Context c) {
        SharedPreferences state = prefs(c);
        cancelAlarm(c, state);
        try { pruneDisplayed(c, null, history(state), System.currentTimeMillis(), Collections.emptySet()); }
        catch (Exception ignored) { /* Corrupt history must not enable posting. */ }
    }

    private static Fact displayedFact(Projection current, JSONObject row, long now) throws Exception {
        if (current == null) return null;
        Fact fact = find(current, row.getString("key"));
        if (fact != null && now >= fact.candidate().available() && now < fact.candidate().expires()) return fact;
        String dedup = dispatchKey(row.optString("dedup", row.getString("key")));
        if (!dedup.startsWith("treasure.chest:")) return null;
        for (Fact replacement : current.facts()) {
            NotificationPlanner.Candidate candidate = replacement.candidate();
            if (dedup.equals(candidate.dedup()) && now >= candidate.available() && now < candidate.expires()) return replacement;
        }
        return null;
    }

    private static void pruneDisplayed(Context c, Projection current, JSONArray entries, long now, Set<String> channels)
        throws Exception {
        SharedPreferences state = prefs(c);
        boolean changed = false;
        for (int i = 0; i < entries.length(); i++) {
            JSONObject row = entries.getJSONObject(i);
            if (!row.has("token") || row.optBoolean("opened")) continue;
            Fact fact = displayedFact(current, row, now);
            if (fact != null && now >= row.getLong("at") && now < row.getLong("expires") &&
                row.getLong("expires") <= fact.entryExpires() && now >= fact.candidate().available() &&
                row.optInt("version") >= 2 && channels.contains(fact.candidate().channel()) &&
                row.optString("contentDigest").equals(contentDigest(fact)) &&
                (row.optInt("promisedTier") == 0 || canPromise(c, current, fact, now))) continue;
            manager(c).cancel(row.getInt("id"));
            row.remove("token");
            changed = true;
        }
        if (changed) state.edit().putString("history", entries.toString()).commit();
    }

    private static long legacyExpiry(JSONArray entries, long now) {
        if (Build.VERSION.SDK_INT >= 26) return Long.MAX_VALUE;
        long earliest = Long.MAX_VALUE;
        for (int i = 0; i < entries.length(); i++) {
            JSONObject row = entries.optJSONObject(i);
            if (row == null || !row.has("token") || !"posted".equals(row.optString("state"))) continue;
            long expires = row.optLong("expires");
            if (expires > now) earliest = Math.min(earliest, expires);
        }
        return earliest;
    }

    private static boolean arm(Context c, SharedPreferences state, long due, String key, String reason) {
        PendingIntent next = PendingIntent.getBroadcast(c, ALARM_ID, alarm(c).putExtra("due", due)
            .putExtra("key", key), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        if (!state.edit().putLong("due", due).putString("dueKey", key).putString("dueReason", reason).commit()) return false;
        AlarmManager alarms = c.getSystemService(AlarmManager.class);
        if (EXPIRE.equals(key)) alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, due, next);
        else alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, due, next);
        return true;
    }

    static String reconcile(Context c, String raw, Intent trigger) {
        SharedPreferences state = prefs(c);
        try {
            long now = System.currentTimeMillis();
            TimeZone zone = TimeZone.getDefault();
            Projection current = projection(raw, now, zone);
            Set<String> allowed = channels(c);
            JSONArray entries = history(state);
            if (current == null || !current.enabled() || allowed.isEmpty()) {
                cancelAlarm(c, state);
                pruneDisplayed(c, null, entries, now, Collections.emptySet());
                return "not_scheduled";
            }
            pruneDisplayed(c, current, entries, now, allowed);
            if (blocked()) {
                long expires = legacyExpiry(entries, now);
                if (expires < Long.MAX_VALUE) arm(c, state, expires, EXPIRE, "expiry");
                else cancelAlarm(c, state);
                return "foreground_or_external_window";
            }
            List<NotificationPlanner.Dispatch> journal = dispatches(entries);
            long prior = state.getLong("due", -1);
            String key = state.getString("dueKey", "");
            Fact priorFact = find(current, key);
            boolean ourAlarm = trigger != null && ALARM.equals(trigger.getAction());
            if (trigger != null && !ourAlarm) {
                cancelAlarm(c, state);
                prior = -1;
            }
            boolean delivered = false;
            if (ourAlarm && trigger.getLongExtra("due", -2) == prior && key.equals(trigger.getStringExtra("key"))) {
                clearAlarm(c, state);
                if (priorFact != null && priorFact.delivery() && now >= prior && now - prior <= NotificationPlanner.LATE &&
                    allowed.contains(priorFact.candidate().channel()) && !blocked() &&
                    NotificationPlanner.permits(priorFact.candidate(), journal, now, current.lastPlay(), zone)) {
                    delivered = post(c, state, entries, current, priorFact, now);
                    journal = dispatches(entries);
                }
                prior = -1;
            }
            if (priorFact != null && priorFact.delivery() && prior >= 0 && now >= prior && now - prior <= NotificationPlanner.LATE &&
                allowed.contains(priorFact.candidate().channel()) &&
                NotificationPlanner.permits(priorFact.candidate(), journal, now, current.lastPlay(), zone))
                return "already_scheduled";

            String local = NotificationPlanner.date(now, zone);
            String preferredDay = state.getString("preferredDay", "");
            int preferred = state.getInt("preferred", 38);
            if (!local.equals(preferredDay)) {
                preferred = NotificationPlanner.preferredBin(current.bins(), local, zone, preferred);
                state.edit().putInt("preferred", preferred).putString("preferredDay", local).apply();
            }
            NotificationPlanner.Plan next = NotificationPlanner.next(current.facts().stream().filter(Fact::delivery).map(fact -> planningCandidate(c, current, fact, now)).collect(Collectors.toList()),
                journal, allowed, now, current.observed(), current.lastPlay(), preferred, zone);
            long expires = legacyExpiry(entries, now);
            if (expires < Long.MAX_VALUE && (next == null || expires <= next.due())) {
                if (prior != expires || !EXPIRE.equals(key))
                    if (!arm(c, state, expires, EXPIRE, "expiry")) return "failed";
                return delivered ? "posted" : "expiry_scheduled";
            }
            if (next == null) {
                cancelAlarm(c, state);
                return delivered ? "posted" : "not_scheduled";
            }
            if (prior == next.due() && key.equals(next.candidate().key())) return "already_scheduled";
            if (!arm(c, state, next.due(), next.candidate().key(), next.candidate().reason())) return "failed";
            event(state, "schedule", next.candidate().reason(), null);
            return delivered ? "posted" : "scheduled";
        } catch (Exception ignored) {
            cancelAlarm(c, state);
            return "failed";
        }
    }

    private static JSONObject catalog(Context c) throws Exception {
        if (catalog == null) try (InputStream source = c.getAssets().open("public/notifications/ru-v1.json")) {
            ByteArrayOutputStream data = new ByteArrayOutputStream();
            byte[] buffer = new byte[4096];
            for (int count; (count = source.read(buffer)) != -1; ) data.write(buffer, 0, count);
            catalog = new JSONObject(data.toString(StandardCharsets.UTF_8.name()));
        }
        return catalog;
    }

    private static String digest(String input) throws Exception {
        String normalized = Normalizer.normalize(input, Normalizer.Form.NFKC).toLowerCase(Locale.ROOT)
            .replaceAll("[\\p{P}\\p{S}\\uFE0F]", " ").replaceAll("\\s+", " ").trim();
        byte[] hash = MessageDigest.getInstance("SHA-256").digest(normalized.getBytes(StandardCharsets.UTF_8));
        StringBuilder result = new StringBuilder();
        for (byte part : hash) result.append(String.format(Locale.ROOT, "%02x", part & 255));
        return result.toString();
    }

    private static String contentDigest(Fact fact) throws Exception {
        return digest(fact.art() + " " + (fact.values() == null ? "" : fact.values().toString()));
    }

    private static String fill(String template, JSONObject values) {
        Matcher matcher = FIELD.matcher(template);
        StringBuffer text = new StringBuffer();
        while (matcher.find()) {
            String value = values.optString(matcher.group(1), "");
            if (value.trim().isEmpty() || value.length() > 100 || value.matches("(?s).*[{}\\r\\n].*")) return null;
            matcher.appendReplacement(text, Matcher.quoteReplacement(value));
        }
        matcher.appendTail(text);
        return text.toString();
    }

    private static String duration(long delta) {
        long minutes = delta / 60_000;
        if (minutes < 1) return "меньше минуты";
        if (minutes < 60) return minutes + " мин";
        return minutes / 60 + " ч" + (minutes % 60 == 0 ? "" : " " + minutes % 60 + " мин");
    }

    private static Copy creative(Context c, Fact fact, JSONArray history, long now, boolean promise) throws Exception {
        JSONObject catalog = catalog(c), values = fact.values() == null ? new JSONObject() : new JSONObject(fact.values().toString());
        String reason = fact.candidate().reason();
        if (reason.equals("treasure.expiry")) values.put("duration", duration(fact.candidate().expires() - now));
        JSONArray copy = catalog.getJSONObject("copy").optJSONArray(reason);
        if (copy == null) return null;
        List<JSONObject> posted = new ArrayList<>();
        for (int i = history.length() - 1; i >= 0; i--) {
            JSONObject row = history.getJSONObject(i);
            if ("posted".equals(row.optString("state"))) posted.add(row);
        }
        List<JSONObject> family = posted.stream().filter(row -> reason.equals(row.optString("reason"))).collect(Collectors.toList());
        List<Copy> variants = new ArrayList<>();
        for (int i = 0; i < copy.length(); i++) {
            JSONObject pair = copy.getJSONObject(i);
            if (fact.forecastTier() != 0 && promise != pair.optBoolean("giftForecast")) continue;
            if (!promise && pair.optBoolean("giftForecast")) continue;
            String title = fill(pair.getString("title"), values), body = fill(pair.getString("body"), values);
            if (title == null || body == null || title.codePointCount(0, title.length()) > 54 ||
                body.codePointCount(0, body.length()) > 132) {
                if (pair.optBoolean("giftForecast")) continue;
                title = pair.getString("fallbackTitle");
                body = pair.getString("fallbackBody");
            }
            JSONArray ids = pair.getJSONArray("compatibleCreativeIds");
            List<String> arts = new ArrayList<>();
            for (int j = 0; j < ids.length(); j++) {
                String id = ids.getString(j);
                if (fact.art().equals(id) || fact.art().isEmpty()) arts.add(id);
            }
            arts.sort(Comparator.<String>comparingInt(id -> !family.isEmpty() && id.equals(family.get(0).optString("creative")) ? 1 : 0)
                .thenComparingLong(id -> lastUse(posted, "creative", id)).thenComparingInt(id -> (fact.candidate().key() + id).hashCode()));
            variants.add(new Copy(pair.getString("templateId"), arts.isEmpty() ? "" : arts.get(0), title, body, digest(title),
                digest(body), pair.getString("providerId"), pair.getString("tone"), pair.getString("locale"), pair.getInt("version"),
                pair.optBoolean("giftForecast")));
        }
        Copy selected = variants.stream().min(Comparator
            .comparingInt((Copy choice) -> !family.isEmpty() && choice.template().equals(family.get(0).optString("template")) ? 1 : 0)
            .thenComparingInt(choice -> family.stream().limit(3).anyMatch(row -> choice.template().equals(row.optString("template"))) ? 1 : 0)
            .thenComparingInt(choice -> posted.stream().limit(12).anyMatch(row -> choice.titleDigest().equals(row.optString("titleDigest")) ||
                choice.bodyDigest().equals(row.optString("bodyDigest"))) ? 1 : 0)
            .thenComparingLong(choice -> lastUse(posted, "template", choice.template()))
            .thenComparingInt(choice -> (fact.candidate().key() + choice.template()).hashCode())).orElse(null);
        return selected == null && promise ? creative(c, fact, history, now, false) : selected;
    }

    private static long lastUse(List<JSONObject> entries, String field, String value) {
        return entries.stream().filter(row -> value.equals(row.optString(field))).mapToLong(row -> row.optLong("at")).max().orElse(0);
    }

    private static Bitmap art(Context c, JSONObject item, int width) {
        if (item == null) return null;
        String path = item.optString("path");
        if (!path.matches("art/[A-Za-z0-9_/-]+\\.webp")) return null;
        try (InputStream first = c.getAssets().open("public/" + path);
             InputStream second = c.getAssets().open("public/" + path)) {
            BitmapFactory.Options opts = new BitmapFactory.Options();
            opts.inJustDecodeBounds = true;
            BitmapFactory.decodeStream(first, null, opts);
            if (opts.outWidth <= 0 || opts.outHeight <= 0) return null;
            opts.inSampleSize = 1;
            while (Math.max(opts.outWidth, opts.outHeight) / opts.inSampleSize > 2 * width) opts.inSampleSize *= 2;
            opts.inJustDecodeBounds = false;
            return BitmapFactory.decodeStream(second, null, opts);
        } catch (Exception ignored) { return null; }
    }

    private static Bitmap expandedArt(Context c, JSONObject visual) {
        Bitmap background = art(c, visual.optJSONObject("bigPicture"), 640);
        if (background == null || !visual.optBoolean("focusObject")) return background;
        Bitmap object = art(c, visual.optJSONObject("largeIcon"), 320);
        if (object == null) return background;

        // The standard Android template owns the final crop. Keep the approved
        // item in the centre of a landscape picture with a subdued backdrop.
        int width = 640, height = 320;
        Bitmap picture = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(picture);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
        float scale = Math.max((float) width / background.getWidth(), (float) height / background.getHeight());
        int cropWidth = Math.max(1, Math.round(width / scale));
        int cropHeight = Math.max(1, Math.round(height / scale));
        int x = (background.getWidth() - cropWidth) / 2;
        int y = (background.getHeight() - cropHeight) / 2;
        canvas.drawBitmap(background, new Rect(x, y, x + cropWidth, y + cropHeight),
            new Rect(0, 0, width, height), paint);
        canvas.drawColor(0x480B211C);
        float itemScale = 260f / Math.max(object.getWidth(), object.getHeight());
        float halfWidth = object.getWidth() * itemScale / 2;
        float halfHeight = object.getHeight() * itemScale / 2;
        paint.setColor(0x5507110D);
        canvas.drawOval(new RectF(205, 251, 435, 282), paint);
        paint.setAlpha(255);
        canvas.drawBitmap(object, null, new RectF(320 - halfWidth, 152 - halfHeight,
            320 + halfWidth, 152 + halfHeight), paint);
        return picture;
    }

    private static void ensureChannel(Context c, String channel) {
        if (Build.VERSION.SDK_INT < 26 || manager(c).getNotificationChannel(channel) != null) return;
        String name = switch (channel) {
            case DAILY -> "Ежедневные раздачи и бонусы";
            case TREASURE -> "Путь сокровищ и события";
            case REWARDS -> "Награды и прогресс";
            default -> "Возвращение в игру";
        };
        NotificationChannel definition = new NotificationChannel(channel, name, NotificationManager.IMPORTANCE_DEFAULT);
        if (channel.equals(REWARDS)) {
            Uri sound = Uri.parse("android.resource://" + c.getPackageName() + "/" + R.raw.solitaire_notification_chime);
            definition.setSound(sound, new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).build());
        }
        manager(c).createNotificationChannel(definition);
    }

    private static boolean post(Context c, SharedPreferences state, JSONArray entries, Projection current, Fact fact, long now)
        throws Exception {
        Copy copy = creative(c, fact, entries, now, canPromise(c, current, fact, now));
        if (copy == null) return false;
        String channel = fact.candidate().channel();
        ensureChannel(c, channel);
        if (blocked() || !channels(c).contains(channel)) return false;
        int id = state.getInt("nextId", 6800);
        String token = UUID.randomUUID().toString();
        JSONObject row = new JSONObject().put("key", fact.candidate().key()).put("dedup", fact.candidate().dedup()).put("reason", fact.candidate().reason())
            .put("provider", copy.provider()).put("template", copy.template()).put("creative", copy.creative())
            .put("tone", copy.tone()).put("locale", copy.locale()).put("version", copy.version())
            .put("titleDigest", copy.titleDigest()).put("bodyDigest", copy.bodyDigest()).put("at", now)
            .put("route", fact.route()).put("target", fact.target()).put("channel", channel)
            .put("state", "attempt").put("id", id).put("token", token).put("expires", fact.entryExpires())
            .put("contentDigest", contentDigest(fact))
            .put("promisedTier", copy.giftForecast() ? fact.forecastTier() : 0);
        while (entries.length() >= MAX_HISTORY) entries.remove(0);
        entries.put(row);
        if (!state.edit().putString("history", entries.toString()).putInt("nextId", id == 7100 ? 6800 : id + 1).commit()) return false;
        event(state, "attempt", fact.candidate().reason(), copy);
        Intent open = new Intent(c, MainActivity.class).setAction(Intent.ACTION_MAIN).putExtra(ENTRY, token)
            .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent entry = PendingIntent.getActivity(c, id, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        NotificationCompat.Builder notification = new NotificationCompat.Builder(c, channel)
            .setSmallIcon(R.drawable.solitaire_notification_icon).setContentTitle(copy.title()).setContentText(copy.body())
            .setContentIntent(entry).setAutoCancel(true).setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(copy.body())).setSilent(!current.sound());
        JSONObject visual = catalog(c).getJSONObject("creatives").optJSONObject(copy.creative());
        if (visual != null) {
            Bitmap icon = art(c, visual.optJSONObject("largeIcon"), 144);
            if (icon != null) notification.setLargeIcon(icon);
            Bitmap picture = expandedArt(c, visual);
            if (picture != null) notification.setStyle(new NotificationCompat.BigPictureStyle().bigPicture(picture)
                .setSummaryText(copy.body()));
        }
        try {
            long postingAt = System.currentTimeMillis(), ttl = fact.entryExpires() - postingAt;
            if (blocked() || !channels(c).contains(channel) || ttl <= 0 || postingAt >= fact.candidate().expires() ||
                copy.giftForecast() && !canPromise(c, current, fact, postingAt))
                throw new IllegalStateException("Presentation changed");
            manager(c).notify(id, notification.setTimeoutAfter(ttl).build());
            row.put("state", "posted");
        } catch (RuntimeException ignored) {
            row.put("state", "failed");
            row.remove("token");
        }
        state.edit().putString("history", entries.toString()).commit();
        event(state, row.getString("state"), fact.candidate().reason(), copy);
        return "posted".equals(row.getString("state"));
    }

    static JSONObject takeEntry(Context c, Intent intent) {
        if (intent == null) return new JSONObject();
        String token = intent.getStringExtra(ENTRY);
        intent.removeExtra(ENTRY);
        if (token == null) return new JSONObject();
        SharedPreferences state = prefs(c);
        try {
            JSONArray journal = history(state);
            for (int i = journal.length() - 1; i >= 0; i--) {
                JSONObject row = journal.getJSONObject(i);
                if (!token.equals(row.optString("token")) || row.optBoolean("opened") || !"posted".equals(row.optString("state"))) continue;
                if (System.currentTimeMillis() >= row.getLong("expires") || System.currentTimeMillis() < row.getLong("at") ||
                    !channels(c).contains(row.getString("channel"))) {
                    row.remove("token");
                    state.edit().putString("history", journal.toString()).commit();
                    manager(c).cancel(row.getInt("id"));
                    return new JSONObject();
                }
                row.put("opened", true);
                row.remove("token");
                if (!state.edit().putString("history", journal.toString()).commit()) return new JSONObject();
                manager(c).cancel(row.getInt("id"));
                return new JSONObject().put("key", row.getString("key")).put("reason", row.getString("reason"))
                    .put("route", row.getString("route")).put("target", row.getString("target")).put("at", row.getLong("at"))
                    .put("expires", row.getLong("expires")).put("provider", row.getString("provider"))
                    .put("template", row.getString("template")).put("creative", row.getString("creative"))
                    .put("tone", row.getString("tone")).put("version", row.getInt("version"));
            }
        } catch (Exception ignored) { /* No open can grant resources. */ }
        return new JSONObject();
    }
}
