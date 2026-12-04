package com.danilah.asocsolitair;

import android.util.AtomicFile;
import android.content.Context;
import android.content.Intent;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** A process-wide disk queue; game codecs and the single coordinated save writer live in TS. */
@CapacitorPlugin(name = "SolitaireStorage")
public class SolitaireStoragePlugin extends Plugin {
    private static final ExecutorService IO = Executors.newSingleThreadExecutor();
    static void reconcileReminder(Context c) { reconcileReminder(c, null, () -> {}); }
    static void reconcileReminder(Context c, Intent trigger, Runnable done) {
        reconcileReminder(c, trigger, ignored -> done.run());
    }
    static void reconcileReminder(Context c, Intent trigger, java.util.function.Consumer<String> done) {
        Context app = c.getApplicationContext();
        IO.execute(() -> {
            String result = "failed";
            try {
                File base = new File(app.getNoBackupFilesDir(), "solitaire-state-v1/asoc-solitaire.save.v1.json");
                AtomicFile file = new AtomicFile(base);
                String value = null;
                try { value = new String(file.readFully(), StandardCharsets.UTF_8); }
                catch (IOException ignored) {}
                result = SolitaireDailyReminder.isTreasureAlarm(trigger) ? "treasure_alarm" : SolitaireDailyReminder.reconcile(app, value, trigger);
                SolitaireDailyReminder.reconcileTreasure(app, value, trigger);
            } finally { done.accept(result); }
        });
    }
    private AtomicFile file(PluginCall call) {
        String key = call.getString("key", "");
        if (!key.matches("[a-zA-Z0-9_.-]{1,100}")) throw new IllegalArgumentException("Invalid storage key");
        File directory = new File(getContext().getNoBackupFilesDir(), "solitaire-state-v1");
        if (!directory.isDirectory() && !directory.mkdirs()) throw new IllegalStateException("Storage unavailable");
        return new AtomicFile(new File(directory, key + ".json"));
    }
    @PluginMethod public void readRecoveryClock(PluginCall call) {
        try {
            int boot = android.provider.Settings.Global.getInt(getContext().getContentResolver(), android.provider.Settings.Global.BOOT_COUNT);
            JSObject result = new JSObject();
            result.put("boot", boot);
            result.put("elapsed", android.os.SystemClock.elapsedRealtime());
            call.resolve(result);
        } catch (Exception unavailable) { call.reject("Monotonic clock unavailable"); }
    }

    @PluginMethod public void get(PluginCall call) { IO.execute(() -> {
        try {
            AtomicFile file = file(call); JSObject result = new JSObject();
            try { result.put("value", new String(file.readFully(), StandardCharsets.UTF_8)); }
            catch (FileNotFoundException absent) {
                // Permission/read failures for an existing file must not become a fresh save.
                if (file.getBaseFile().exists() || new File(file.getBaseFile() + ".bak").exists()) throw absent;
                result.put("value", org.json.JSONObject.NULL);
            }
            call.resolve(result);
        } catch (Exception error) { call.reject("Storage read failed"); }
    }); }
    @PluginMethod public void set(PluginCall call) { IO.execute(() -> {
        FileOutputStream out = null; AtomicFile file = null;
        try {
            String value = call.getString("value"); if (value == null) throw new IllegalArgumentException("Missing value");
            byte[] bytes = value.getBytes(StandardCharsets.UTF_8);
            if (bytes.length > 4 * 1024 * 1024) throw new IllegalArgumentException("Save too large");
            file = file(call); out = file.startWrite(); out.write(bytes); file.finishWrite(out); out = null;
            if (!Arrays.equals(file.readFully(), bytes)) throw new IOException("Write verification failed");
            call.resolve();
        } catch (Exception error) { if (file != null && out != null) file.failWrite(out); call.reject("Storage write failed"); }
    }); }
    @PluginMethod public void remove(PluginCall call) { IO.execute(() -> {
        try { AtomicFile file = file(call); file.delete(); if (file.getBaseFile().exists()) throw new IOException("Delete failed"); call.resolve(); }
        catch (Exception error) { call.reject("Storage remove failed"); }
    }); }
}
