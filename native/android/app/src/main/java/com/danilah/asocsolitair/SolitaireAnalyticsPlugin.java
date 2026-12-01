package com.danilah.asocsolitair;

import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import io.appmetrica.analytics.AppMetrica;
import org.json.JSONObject;
import org.json.JSONArray;
import android.content.Context;
import java.util.LinkedHashSet;
import java.io.InputStream;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Iterator;

/** Road Lines transport, with one shared per-event schema instead of two hand-maintained whitelists. */
@CapacitorPlugin(name = "SolitaireAnalytics")
public class SolitaireAnalyticsPlugin extends Plugin {
    private JSONObject contract = new JSONObject();
    private static final LinkedHashSet<String> accepted = new LinkedHashSet<>();
    private static boolean loadedAccepted;
    private static final int LIMIT = 256;
    private void result(PluginCall call, boolean ok, String reason) {
        JSObject response = new JSObject();
        response.put("accepted", ok); response.put("reason", reason);
        call.resolve(response);
    }
    @Override public void load() {
        try (InputStream in = getContext().getAssets().open("solitaire-analytics-contract.json")) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buffer = new byte[1024]; int n;
            while ((n = in.read(buffer)) != -1) out.write(buffer, 0, n);
            contract = new JSONObject(new String(out.toByteArray(), StandardCharsets.UTF_8));
        } catch (Exception ignored) { /* Invalid/missing contract disables transport. */ }
    }
    @PluginMethod public void report(PluginCall call) {
        String name = call.getString("event", "");
        if ("ad_impression_revenue".equals(name)) { call.reject("Native impression required"); return; }
        JSObject params = call.getObject("params", new JSObject());
        JSONObject fields = contract.optJSONObject(name);
        if (fields == null || fields.length() != params.length()) { call.reject("Invalid event"); return; }
        Iterator<String> keys = fields.keys();
        while (keys.hasNext()) {
            String key = keys.next(), type = fields.optString(key); Object value = params.opt(key);
            boolean valid = "string".equals(type) ? value instanceof String && ((String)value).length() <= 160
                : "boolean".equals(type) ? value instanceof Boolean
                : "number".equals(type) && value instanceof Number && Double.isFinite(((Number)value).doubleValue());
            if (!valid) { call.reject("Invalid event parameter"); return; }
        }
        String id = call.getString("id", "");
        if (!id.isEmpty() && (!id.matches("[a-zA-Z0-9_:-]{1,160}") ||
            !name.matches("level_start|level_win|level_fail|daily_start|daily_completion|helper_used|helper_purchase|reward_granted"))) {
            call.reject("Invalid committed event identity"); return;
        }
        if (!SolitaireApplication.analyticsEnabled) { result(call, false, "disabled"); return; }
        synchronized (accepted) {
            android.content.SharedPreferences prefs = getContext().getSharedPreferences("solitaire_analytics_v1", Context.MODE_PRIVATE);
            if (!loadedAccepted) {
                try {
                    JSONArray saved = new JSONArray(prefs.getString("accepted", "[]"));
                    for (int i = Math.max(0, saved.length() - LIMIT); i < saved.length(); i++) accepted.add(saved.getString(i));
                } catch (Exception ignored) {}
                loadedAccepted = true;
            }
            if (!id.isEmpty() && accepted.contains(id)) { result(call, true, "duplicate"); return; }
            try {
                AppMetrica.reportEvent(name, params.toString());
                if (!id.isEmpty()) {
                    accepted.add(id);
                    if (accepted.size() > LIMIT) accepted.remove(accepted.iterator().next());
                    prefs.edit().putString("accepted", new JSONArray(accepted).toString()).apply();
                }
                result(call, true, "reported");
            } catch (RuntimeException ignored) { result(call, false, "sdk_error"); }
        }
    }
}
