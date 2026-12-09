package com.danilah.asocsolitair;

import android.content.Context;
import android.media.AudioAttributes;
import android.os.*;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Road Lines native capability/freshness recipe, with Solitaire cues and a cancellation generation. */
@CapacitorPlugin(name = "SolitaireFeedback")
public class SolitaireFeedbackPlugin extends Plugin {
    private final Handler handler = new Handler(Looper.getMainLooper());
    private boolean foreground = true, enabled;
    private long generation = -1, lastPulse = -1000, protectedUntil;
    private Vibrator vibrator() {
        if (Build.VERSION.SDK_INT >= 31) {
            VibratorManager manager = (VibratorManager)getContext().getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
            return manager == null ? null : manager.getDefaultVibrator();
        }
        return (Vibrator)getContext().getSystemService(Context.VIBRATOR_SERVICE);
    }
    @PluginMethod public void pulse(PluginCall call) { handler.post(() -> {
        String cue = call.getString("cue", "");
        long issued = BridgeNumbers.counter(call.getData().opt("issuedAt"));
        long epoch = BridgeNumbers.counter(call.getData().opt("generation")), now = SystemClock.uptimeMillis();
        boolean rejectedPlacement = cue.equals("invalid-heavy");
        int hold = switch (cue) { case "win" -> 220; case "loss" -> 145; case "complete" -> 90; case "streak-break" -> 80; default -> 0; };
        if (issued < 0 || epoch < 0 || epoch != generation || Math.abs(System.currentTimeMillis() - issued) > 250 ||
                !foreground || !enabled || hold == 0 && (now < protectedUntil || now - lastPulse < 60 && !rejectedPlacement)) {
            call.resolve(); return;
        }
        if (!cue.matches("button|transfer|complete|invalid|hint|undo|coins|win|loss|streak-break|draw|invalid-heavy|coin-land")) { call.reject("Invalid haptic cue"); return; }
        try {
            Vibrator v = vibrator();
            if (v != null && v.hasVibrator()) {
                lastPulse = now;
                if (hold != 0) protectedUntil = now + hold;
                AudioAttributes attributes = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build();
                boolean accent = cue.equals("win") || cue.equals("complete") || rejectedPlacement;
                long[] timings = cue.equals("win") ? new long[]{0, 30, 42, 40, 50, 58}
                    : cue.equals("complete") ? new long[]{0, 25, 30, 35}
                    : cue.equals("loss") ? new long[]{0, 36, 55, 54}
                    : cue.equals("streak-break") ? new long[]{0, 19, 32, 28}
                    : cue.equals("undo") ? new long[]{0, 12, 20, 18}
                    : rejectedPlacement ? new long[]{0, 24, 28, 26}
                    : cue.equals("invalid") ? new long[]{0, 16, 25, 16} : null;
                if (timings != null) {
                    if (Build.VERSION.SDK_INT >= 26 && v.hasAmplitudeControl()) {
                        int[] amplitudes = new int[timings.length];
                        for (int i=1; i<amplitudes.length; i+=2) amplitudes[i] = accent ? 230 : 170;
                        v.vibrate(VibrationEffect.createWaveform(timings, amplitudes, -1), attributes);
                    } else v.vibrate(timings, -1, attributes);
                } else {
                    long duration = cue.equals("transfer") || cue.equals("draw") ? 16 : 12;
                    if (Build.VERSION.SDK_INT >= 26) v.vibrate(VibrationEffect.createOneShot(duration,
                        v.hasAmplitudeControl() ? (cue.equals("coins") || cue.equals("coin-land")) ? 140 : 170 : VibrationEffect.DEFAULT_AMPLITUDE), attributes);
                    else v.vibrate(duration, attributes);
                }
            }
            call.resolve();
        } catch (RuntimeException error) { call.reject("Haptics unavailable"); }
    }); }
    @PluginMethod public void configure(PluginCall call) { handler.post(() -> {
        long next = BridgeNumbers.counter(call.getData().opt("generation"));
        if (next > generation) {
            generation = next;
            enabled = foreground && call.getBoolean("enabled", false);
            stop();
        }
        call.resolve();
    }); }
    private void stop() {
        lastPulse = -1000;
        protectedUntil = 0;
        try { Vibrator v = vibrator(); if (v != null) v.cancel(); } catch (RuntimeException ignored) {}
    }
    @Override protected void handleOnPause() { foreground = false; enabled = false; generation++; stop(); }
    @Override protected void handleOnResume() { foreground = true; }
    @Override protected void handleOnDestroy() { foreground = false; enabled = false; generation++; stop(); handler.removeCallbacksAndMessages(null); }
}
