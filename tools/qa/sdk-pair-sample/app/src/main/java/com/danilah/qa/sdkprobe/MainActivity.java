package com.danilah.qa.sdkprobe;

import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.ApplicationInfo;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.os.Bundle;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Log;
import android.view.View;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.LinearLayout;
import android.widget.TextView;
import com.yandex.mobile.ads.common.AdError;
import com.yandex.mobile.ads.common.AdRequest;
import com.yandex.mobile.ads.common.ImpressionData;
import com.yandex.mobile.ads.common.AdRequestError;
import com.yandex.mobile.ads.common.YandexAds;
import com.yandex.mobile.ads.interstitial.InterstitialAd;
import com.yandex.mobile.ads.interstitial.InterstitialAdLoader;
import com.yandex.mobile.ads.interstitial.InterstitialAdLoadListener;
import com.yandex.mobile.ads.interstitial.InterstitialAdEventListener;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import java.util.Locale;

/**
 * Disposable SDK 8.8.1 guarded demo diagnostic. Show only with explicit QA intent.
 * The operator must arm Yandex Debug Panel's LOCAL report collection before
 * voluntarily issuing the one hardcoded demo request.
 */
public final class MainActivity extends Activity {
    private static final String TAG = "QAAdsProbe";
    private static final String PACKAGE = "com.danilah.qa.sdkprobe.v881";
    private static final String DEMO = "demo-interstitial-yandex";
    private static final String ONCE = "demo_request_issued";
    private static final String SHOW_ONCE = "demo_show_issued";
    private InterstitialAdLoader loader;
    private InterstitialAd loadedAd;
    private Button panel, load, show, post;
    private CheckBox collectorArmed;
    private TextView status, previewState;
    private SharedPreferences guard;
    private boolean initialized, panelOpened, panelDeparted, panelReturned, attempted, destroyed, previewOnly;
    private boolean showAllowed, showAttempted, dismissed, postInputUsed, activityResumed;

    private void trace(String event) {
        // Every event argument consists only of fixed tokens or a numeric SDK code.
        // No raw SDK error description, device ID, advertising ID, URL or payload.
        Log.i(TAG, "event=" + event + " utc_ms=" + System.currentTimeMillis()
                + " elapsed_ms=" + SystemClock.elapsedRealtime());
    }

    private void mark(String event) {
        trace(event);
        if (status != null) status.setText(event);
    }

    @Override public void onCreate(Bundle b) {
        super.onCreate(b);
        if (!PACKAGE.equals(getPackageName())
                || (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) == 0) {
            finish();
            return;
        }
        previewOnly = !getIntent().getBooleanExtra("qa_panel_diagnostic_one_load", false)
                || getIntent().getBooleanExtra("qa_panel_preview_only", false);
        showAllowed = !previewOnly && getIntent().getBooleanExtra("qa_panel_show_once", false);
        guard = getSharedPreferences("qa_demo_diagnostic_guard", MODE_PRIVATE);
        attempted = guard.getBoolean(ONCE, false);
        showAttempted = guard.getBoolean(SHOW_ONCE, false);
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        layout.setPadding(40, 80, 40, 40);
        status = new TextView(this);
        panel = new Button(this);
        panel.setId(R.id.qa_preview_panel);
        panel.setAllCaps(false);
        panel.setContentDescription("qa_preview_open_panel");
        panel.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_YES);
        panel.setText("Open SDK Debug Panel");
        panel.setEnabled(false);
        collectorArmed = new CheckBox(this);
        collectorArmed.setId(R.id.qa_preview_collector);
        collectorArmed.setContentDescription("qa_preview_collector");
        collectorArmed.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_YES);
        collectorArmed.setText("I enabled local report collection in Debug Panel and returned");
        collectorArmed.setEnabled(false);
        load = new Button(this);
        load.setId(R.id.qa_preview_load);
        load.setAllCaps(false);
        load.setContentDescription("qa_preview_load_demo");
        load.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_YES);
        load.setText(showAllowed ? "Load one demo interstitial" : "Load one demo interstitial (no show)");
        load.setEnabled(false);
        show = new Button(this);
        show.setId(R.id.qa_demo_show);
        show.setAllCaps(false);
        show.setContentDescription("qa_demo_show_once");
        show.setText("Show one loaded demo interstitial");
        show.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_YES);
        show.setEnabled(false);
        post = new Button(this);
        post.setId(R.id.qa_demo_post_input);
        post.setAllCaps(false);
        post.setContentDescription("qa_demo_post_dismiss_input");
        post.setText("Verify input after ad dismissal");
        post.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_YES);
        post.setEnabled(false);
        previewState = new TextView(this);
        previewState.setId(R.id.qa_preview_state);
        previewState.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_YES);
        previewState.setVisibility(previewOnly ? View.VISIBLE : View.GONE);
        layout.addView(status);
        layout.addView(previewState);
        layout.addView(panel);
        layout.addView(collectorArmed);
        layout.addView(load);
        layout.addView(show);
        layout.addView(post);
        setContentView(layout);
        panel.setOnClickListener(v -> openPanel());
        collectorArmed.setOnCheckedChangeListener((button, checked) -> {
            updateGate();
            if (checked && !previewOnly && panelReturned && hasWindowFocus()) {
                mark("collector_confirmed");
                mark("diagnostic_load_enabled=" + load.isEnabled());
            }
        });
        load.setOnClickListener(v -> requestOnce());
        show.setOnClickListener(v -> showOnce());
        post.setOnClickListener(v -> verifyPostInput());

        YandexAds.setLocationTracking(false);
        YandexAds.initialize(getApplicationContext(), () -> runOnUiThread(() -> {
            if (destroyed) return;
            if (!"8.8.1".equals(YandexAds.getLibraryVersion())) {
                mark("unexpected_sdk_version");
                return;
            }
            initialized = true;
            mark("sdk_initialized sdk=8.8.1");
            panel.setEnabled(true);
            mark(previewOnly ? "preview_only_no_request" : attempted ? "already_requested" : "awaiting_debug_panel");
            updateGate();
            if (showAllowed) mark("show_mode_authorized");
            if (previewOnly) {
                mark("preview_load_enabled=" + load.isEnabled());
            }
        }));
    }

    private void openPanel() {
        if (!initialized || destroyed || !activityResumed || !hasWindowFocus()) return;
        if (!attempted) {
            panelOpened = true;
            panelDeparted = false;
            panelReturned = false;
            collectorArmed.setChecked(false);
            collectorArmed.setEnabled(false);
            updateGate();
        }
        mark("debug_panel_open_requested");
        YandexAds.showDebugPanel(this);
    }

    @Override protected void onResume() {
        super.onResume();
        activityResumed = true;
        trace("activity_resumed");
        trace(hasWindowFocus() ? "activity_focus_gained" : "activity_focus_lost");
        updateGate();
    }

    @Override protected void onPause() {
        activityResumed = false;
        trace("activity_paused");
        updateGate();
        super.onPause();
    }

    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        trace(focused ? "activity_focus_gained" : "activity_focus_lost");
        if (collectorArmed == null || previewOnly || attempted || !panelOpened) return;
        if (!focused) panelDeparted = true;
        if (focused && panelDeparted && !panelReturned) {
            panelReturned = true;
            collectorArmed.setEnabled(true);
            mark("debug_panel_focus_return");
        }
        updateGate();
    }

    private void updateGate() {
        if (load == null || collectorArmed == null) return;
        load.setEnabled(!previewOnly && initialized && panelReturned && collectorArmed.isChecked()
                && !attempted && !destroyed && activityResumed && hasWindowFocus());
        if (previewOnly && previewState != null) {
            String state = load.isEnabled() ? "qa_preview_mode_load_ENABLED" : "qa_preview_mode_load_disabled";
            // The accessibility text is derived from the actual View.isEnabled result.
            previewState.setText(state);
            previewState.setContentDescription(state);
        }
    }

    private String networkState() {
        try {
            ConnectivityManager manager = (ConnectivityManager)
                    getSystemService(Context.CONNECTIVITY_SERVICE);
            if (manager == null) return "unknown";
            Network network = manager.getActiveNetwork();
            if (network == null) return "absent";
            NetworkCapabilities caps = manager.getNetworkCapabilities(network);
            if (caps == null) return "unknown";
            return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
                    ? "validated" : "not_validated";
        } catch (RuntimeException ignored) {
            return "unknown";
        }
    }

    // Fixed whitelist only. Do not paste raw text, even on unrecognised errors.
    // These are symptom classes inferred from description text, NOT mappings of
    // Yandex numeric codes to causes. Unknown remains unknown.
    private static String describe(String text) {
        if (text == null) return "absent";
        String v = text.toLowerCase(Locale.ROOT).trim();
        if (v.contains("noadsavailable") || v.contains("no ads available")
                || v.contains("no fill")) return "no_ads_words";
        if (v.contains("network error") || v.contains("no internet") || v.contains("no network")
                || v.contains("network is not available") || v.contains("network is unavailable")
                || v.contains("connection failed") || v.contains("connection error"))
            return "network_words";
        if (v.contains("timed out") || v.contains("timeout")) return "timeout_words";
        if (v.contains("provided block id") && v.contains("exist")) return "block_id_words";
        if (v.contains("invalid request")) return "invalid_request_words";
        if (v.contains("configuration") && (v.contains("reject") || v.contains("invalid")))
            return "configuration_words";
        if (v.contains("internal error")) return "internal_error_words";
        return "unclassified";
    }

    private void requestOnce() {
        if (previewOnly || !initialized || attempted || destroyed || !panelReturned
                || !collectorArmed.isChecked() || !activityResumed || !hasWindowFocus()) return;
        String network = networkState();
        if (!"validated".equals(network)) {
            load.setEnabled(false);
            mark("request_network_not_validated network=" + network);
            return;
        }
        // Persist BEFORE calling SDK. Relaunch/rotation cannot issue a second
        // request; a failed persistence operation is fail-closed.
        if (!guard.edit().putBoolean(ONCE, true).commit()) {
            mark("request_guard_persistence_failed");
            return;
        }
        attempted = true;
        load.setEnabled(false);
        collectorArmed.setEnabled(false);
        mark("one_demo_request network=" + network);
        loader = new InterstitialAdLoader(this);
        loader.loadAd(new AdRequest.Builder(DEMO).build(), new InterstitialAdLoadListener() {
            @Override public void onAdLoaded(@NonNull InterstitialAd value) {
                if (destroyed) return;
                loadedAd = value;
                mark("demo_loaded");
                show.setEnabled(showAllowed && !showAttempted && !dismissed);
            }
            @Override public void onAdFailedToLoad(@NonNull AdRequestError error) {
                if (destroyed) return;
                mark("demo_load_error code=" + error.getCode()
                        + " description_class=" + describe(error.getDescription()));
            }
        });
    }

    private void showOnce() {
        if (Looper.myLooper() != Looper.getMainLooper()) { mark("show_wrong_thread"); return; }
        if (!showAllowed || previewOnly || destroyed || showAttempted || dismissed
                || loadedAd == null || !activityResumed || !hasWindowFocus() || !show.isEnabled()) return;
        if (!guard.edit().putBoolean(SHOW_ONCE, true).commit()) {
            show.setEnabled(false);
            mark("show_guard_persistence_failed");
            return;
        }
        showAttempted = true;
        show.setEnabled(false);
        // Strong Activity field keeps the SDK ad alive throughout the actual display.
        loadedAd.setAdEventListener(new InterstitialAdEventListener() {
            @Override public void onAdShown() { mark("ad_shown"); }
            @Override public void onAdImpression(@Nullable ImpressionData data) { mark("ad_impression"); }
            @Override public void onAdClicked() { mark("ad_clicked"); }
            @Override public void onAdFailedToShow(@NonNull AdError error) {
                mark("ad_show_error description_class=" + describe(error.getDescription()));
                releaseAd();
            }
            @Override public void onAdDismissed() {
                mark("ad_dismissed");
                if (dismissed) { mark("duplicate_ad_dismissed"); return; }
                dismissed = true;
                releaseAd();
                post.setEnabled(true);
            }
        });
        mark("one_demo_show_call");
        loadedAd.show(this);
    }

    private void releaseAd() {
        if (loadedAd != null) loadedAd.setAdEventListener(null);
        loadedAd = null;
    }

    private void verifyPostInput() {
        if (!dismissed || destroyed || postInputUsed || !activityResumed || !hasWindowFocus() || !post.isEnabled()) return;
        postInputUsed = true;
        post.setEnabled(false);
        mark("post_dismiss_input");
    }

    @Override protected void onDestroy() {
        destroyed = true;
        if (loader != null) loader.cancelLoading();
        loader = null;
        releaseAd();
        super.onDestroy();
    }
}
