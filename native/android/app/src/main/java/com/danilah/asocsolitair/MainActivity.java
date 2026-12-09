package com.danilah.asocsolitair;

import com.getcapacitor.BridgeActivity;
import android.content.res.Configuration;
import android.content.Intent;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.view.View;
import androidx.core.graphics.ColorUtils;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

public class MainActivity extends BridgeActivity {
    static volatile boolean appForeground;
    // Splash fallback until the WebView's current scene supplies its surfaces.
    private int edgeTop = 0xff155861;
    private int edgeBottom = edgeTop;
    private int edgeSide = edgeTop;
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
        View content = findViewById(android.R.id.content);
        content.setBackgroundColor(edgeTop);
        applyEdgeAppearance(WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView()));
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
        applyEdgeAppearance(controller);
        controller.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        controller.hide(WindowInsetsCompat.Type.systemBars());
    }

    void paintEdges(int top, int bottom, int side) {
        if (edgeTop == top && edgeBottom == bottom && edgeSide == side) return;
        edgeTop = top;
        edgeBottom = bottom;
        edgeSide = side;
        // CSS paints the actual edge-to-edge WebView. This fallback is behind
        // it and the SDK view, including when the window changes its bounds.
        View content = findViewById(android.R.id.content);
        content.setBackground(new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, new int[]{top, side, bottom}));
        applyEdgeAppearance(WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView()));
    }

    private void applyEdgeAppearance(WindowInsetsControllerCompat controller) {
        controller.setAppearanceLightStatusBars(useDarkIcons(edgeTop));
        controller.setAppearanceLightNavigationBars(useDarkIcons(edgeBottom));
    }

    private static boolean useDarkIcons(int color) {
        // Use the glyph color with the higher contrast against this surface.
        return ColorUtils.calculateLuminance(color) > 0.179;
    }

    private void applyGameTextZoom() {
        if (getBridge() != null) {
            getBridge().getWebView().getSettings().setTextZoom(100);
        }
    }
}
