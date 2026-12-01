package com.danilah.asocsolitair;

import com.getcapacitor.BridgeActivity;
import android.content.res.Configuration;
import android.content.Intent;
import android.os.Bundle;
import android.view.View;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

public class MainActivity extends BridgeActivity {
    static volatile boolean appForeground;
    @Override public void onCreate(Bundle savedInstanceState) {
        registerPlugin(SolitaireAdsPlugin.class);
        registerPlugin(SolitaireAnalyticsPlugin.class);
        registerPlugin(SolitaireFeedbackPlugin.class);
        registerPlugin(SolitaireStoragePlugin.class);
        registerPlugin(SolitaireAudioPlugin.class);
        registerPlugin(SolitaireWindowPlugin.class);
        registerPlugin(SolitaireEngagementPlugin.class);
        super.onCreate(savedInstanceState);
        applyGameTextZoom();
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView()).setAppearanceLightStatusBars(false);
        WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView()).setAppearanceLightNavigationBars(false);
        View content = findViewById(android.R.id.content);
        content.setBackgroundColor(0xff1c676b);
        // Background reaches physical edges. Interactive safe bounds are
        // projected once into CSS by SolitaireWindow, not native padding.
        content.setPadding(0, 0, 0, 0);
        ViewCompat.requestApplyInsets(content);
        immersive();
    }

    @Override public void onResume() {
        super.onResume();
        appForeground = true;
        applyGameTextZoom();
        immersive();
    }

    @Override public void onPause() {
        appForeground = false;
        super.onPause();
    }

    @Override protected void onNewIntent(Intent intent) {
        setIntent(intent);
        super.onNewIntent(intent);
    }

    @Override public void onConfigurationChanged(Configuration configuration) {
        super.onConfigurationChanged(configuration);
        applyGameTextZoom();
        immersive();
    }

    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused) immersive();
    }

    private void immersive() {
        // Only our Activity owns this call; never touch a provider AdActivity.
        if (!hasWindowFocus()) return;
        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        controller.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        controller.hide(WindowInsetsCompat.Type.systemBars());
    }

    private void applyGameTextZoom() {
        if (getBridge() != null) {
            getBridge().getWebView().getSettings().setTextZoom(100);
        }
    }
}
