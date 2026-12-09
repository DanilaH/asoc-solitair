package com.danilah.asocsolitair;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.os.Build;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;

/** OS audio focus is independent of the app/visibility/ad blockers. */
@CapacitorPlugin(name = "SolitaireAudio")
public class SolitaireAudioPlugin extends Plugin {
    private AudioManager manager;
    private AudioFocusRequest request;
    private boolean enabled, held, foreground = true;
    private long generation = -1, ownership;
    private AudioManager.OnAudioFocusChangeListener listener;
    private void emit(boolean focused) {
        JSObject value = new JSObject();
        value.put("focused", focused); value.put("generation", generation);
        notifyListeners("audioFocus", value);
    }
    @Override public void load() { manager = (AudioManager)getContext().getSystemService(Context.AUDIO_SERVICE); }
    @PluginMethod public void configure(PluginCall call) { getActivity().runOnUiThread(() -> {
        long next = BridgeNumbers.counter(call.getData().opt("generation"));
        if (next > generation) {
            generation = next;
            enabled = call.getBoolean("enabled", false);
            if (enabled && foreground) acquire(); else abandon();
        }
        JSObject state = new JSObject(); state.put("focused", held && enabled && foreground); call.resolve(state);
    }); }
    private void acquire() {
        if (listener != null || manager == null) return;
        long token = ++ownership;
        listener = change -> getActivity().runOnUiThread(() -> {
            if (token != ownership || !enabled || !foreground) return;
            held = change == AudioManager.AUDIOFOCUS_GAIN;
            emit(held);
        });
        int result;
        if (Build.VERSION.SDK_INT >= 26) {
            request = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                .setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
                .setOnAudioFocusChangeListener(listener).setWillPauseWhenDucked(true).build();
            result = manager.requestAudioFocus(request);
        } else result = manager.requestAudioFocus(listener, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN);
        held = result == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
        if (!held) { listener = null; request = null; }
        emit(held);
    }
    private void abandon() {
        ownership++;
        if (manager != null && listener != null) {
            if (Build.VERSION.SDK_INT >= 26 && request != null) manager.abandonAudioFocusRequest(request);
            else manager.abandonAudioFocus(listener);
        }
        listener = null; request = null; held = false; emit(false);
    }
    @Override protected void handleOnPause() { foreground = false; abandon(); }
    @Override protected void handleOnResume() { foreground = true; if (enabled) acquire(); }
    @Override protected void handleOnDestroy() { enabled = false; abandon(); }
}
