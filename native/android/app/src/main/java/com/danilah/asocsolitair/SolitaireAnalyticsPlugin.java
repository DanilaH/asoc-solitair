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
    private static final int LIMIT = 768;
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
    @PluginMethod public void deliveryStatus(PluginCall call) {
        if (!BuildConfig.DEBUG || !BuildConfig.AD_MODE.equals("test")) { call.reject("Test diagnostics only"); return; }
        call.resolve(new JSObject().put("configured", SolitaireApplication.analyticsEnabled));
    }
    @PluginMethod public void report(PluginCall call) {
        String name = call.getString("event", "");
        if ("ad_impression_revenue".equals(name)) { call.reject("Native impression required"); return; }
        JSObject params = call.getObject("params", new JSObject());
        Object schema = params.opt("schema");
        boolean current = schema instanceof Number && ((Number)schema).doubleValue() == 2;
        boolean legacy = schema instanceof Number && ((Number)schema).doubleValue() == 1;
        JSONObject events = contract.optJSONObject(current ? "current" : "legacy");
        JSONObject fields = events == null ? null : events.optJSONObject(name);
        JSONObject common = current ? contract.optJSONObject("context") : new JSONObject();
        if ((!current && !legacy) || fields == null || common == null || !validFields(fields, params) || !validFields(common, params)) {
            call.reject("Invalid event"); return;
        }
        Iterator<String> provided = params.keys();
        while (provided.hasNext()) {
            String field = provided.next();
            if (!fields.has(field) && !common.has(field)) { call.reject("Unknown event parameter"); return; }
        }
        String id = call.getString("id", "");
        if (!id.isEmpty() && (!id.matches("[a-zA-Z0-9_:-]{1,160}") || !listed(contract.optJSONArray("committed"), name))) {
            call.reject("Invalid committed event identity"); return;
        }
        if (current) {
            params.put("channel", !BuildConfig.DEBUG && BuildConfig.AD_MODE.equals("live") ? "live" :
                getContext().getPackageName().endsWith(".debug.rc") ? "rc" : "qa");
            params.put("build", BuildConfig.VERSION_NAME + "+" + BuildConfig.VERSION_CODE);
            if (!id.isEmpty()) params.put("eventId", id);
        }
        if (!SolitaireApplication.analyticsEnabled) {
            capture(name, params, id, "disabled");
            result(call, false, "disabled"); return;
        }
        synchronized (accepted) {
            android.content.SharedPreferences prefs = getContext().getSharedPreferences("solitaire_analytics_v1", Context.MODE_PRIVATE);
            if (!loadedAccepted) {
                try {
                    JSONArray saved = new JSONArray(prefs.getString("accepted", "[]"));
                    for (int i = Math.max(0, saved.length() - LIMIT); i < saved.length(); i++) accepted.add(saved.getString(i));
                } catch (Exception ignored) {}
                loadedAccepted = true;
            }
            if (!id.isEmpty() && accepted.contains(id)) {
                capture(name, params, id, "duplicate");
                result(call, true, "duplicate"); return;
            }
            try {
                AppMetrica.reportEvent(name, params.toString());
                if (!id.isEmpty()) {
                    accepted.add(id);
                    if (accepted.size() > LIMIT) accepted.remove(accepted.iterator().next());
                    prefs.edit().putString("accepted", new JSONArray(accepted).toString()).apply();
                }
                capture(name, params, id, "reported");
                result(call, true, "reported");
            } catch (RuntimeException ignored) { capture(name, params, id, "sdk_error"); result(call, false, "sdk_error"); }
        }
    }

    private static boolean listed(JSONArray values, String value) {
        if (values == null) return false;
        for (int i = 0; i < values.length(); i++) if (value.equals(values.optString(i))) return true;
        return false;
    }
    private static boolean validFields(JSONObject fields, JSONObject params) {
        Iterator<String> keys = fields.keys();
        while (keys.hasNext()) {
            String key = keys.next();
            Object value = params.opt(key);
            Object descriptor = fields.opt(key);
            if (descriptor instanceof JSONArray) {
                if (!(value instanceof String) || !listed((JSONArray)descriptor, (String)value)) return false;
                continue;
            }
            String type = fields.optString(key);
            if (type.startsWith("?")) {
                if (!params.has(key)) continue;
                type = type.substring(1);
            }
            boolean valid = "token".equals(type) ? value instanceof String && ((String)value).matches("[A-Za-z0-9_.:-]{1,160}")
                : "string".equals(type) ? value instanceof String && ((String)value).length() <= 160
                : "boolean".equals(type) ? value instanceof Boolean
                : "number".equals(type) && value instanceof Number && Double.isFinite(((Number)value).doubleValue());
            if (!valid) return false;
        }
        return true;
    }
    private static void capture(String name, JSObject params, String id, String status) {
        if (!BuildConfig.DEBUG || !BuildConfig.AD_MODE.equals("test") || params.optInt("schema") != 2) return;
        JSObject row = new JSObject();
        row.put("event", name); row.put("params", params); row.put("id", id); row.put("status", status);
        android.util.Log.i("SolitaireAnalytics", row.toString());
    }
}
