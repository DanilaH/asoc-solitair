package com.danilah.asocsolitair;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.UUID;
import ru.rustore.sdk.core.exception.RuStoreApplicationBannedException;
import ru.rustore.sdk.core.exception.RuStoreNotInstalledException;
import ru.rustore.sdk.core.exception.RuStoreOutdatedException;
import ru.rustore.sdk.core.exception.RuStoreUserBannedException;
import ru.rustore.sdk.core.exception.RuStoreUserUnauthorizedException;
import ru.rustore.sdk.review.RuStoreReviewManager;
import ru.rustore.sdk.review.RuStoreReviewManagerFactory;
import ru.rustore.sdk.review.errors.RuStoreInvalidReviewInfo;
import ru.rustore.sdk.review.errors.RuStoreRequestLimitReached;
import ru.rustore.sdk.review.errors.RuStoreReviewExists;
import ru.rustore.sdk.review.model.ReviewInfo;

@CapacitorPlugin(name = "SolitaireEngagement", permissions = {
    @Permission(alias = "notifications", strings = {Manifest.permission.POST_NOTIFICATIONS})
})
public class SolitaireEngagementPlugin extends Plugin {
    private final Handler handler = new Handler(Looper.getMainLooper());
    static volatile boolean externalWindow;
    private boolean foreground = true, notificationRequest, preparing, launching, leftWindow;
    private int generation;
    private long preparedAt, launchAt, focusedAt;
    private String token = "", lastStatus = "idle";
    private PluginCall pending;
    private RuStoreReviewManager manager;
    private ReviewInfo prepared;

    private SharedPreferences reviewPrefs() {
        return getContext().getSharedPreferences("solitaire_review_v1", Context.MODE_PRIVATE);
    }
    private boolean focused() {
        return foreground && !getActivity().isFinishing() && !getActivity().isDestroyed() && getActivity().hasWindowFocus();
    }
    private boolean storeInstall() {
        if (BuildConfig.DEBUG) return false;
        try {
            String installer = Build.VERSION.SDK_INT >= 30 ?
                getContext().getPackageManager().getInstallSourceInfo(getContext().getPackageName()).getInstallingPackageName() :
                getContext().getPackageManager().getInstallerPackageName(getContext().getPackageName());
            return "ru.vk.store".equals(installer);
        } catch (Exception error) { return false; }
    }
    private JSObject snapshot(String status, String requested) {
        return new JSObject().put("status", status).put("token", token).put("active", launching)
            .put("launched", !requested.isEmpty() && requested.equals(reviewPrefs().getString("started", "")))
            .put("foreground", focused());
    }
    private void finishReview(String status) {
        PluginCall call = pending;
        pending = null;
        lastStatus = status;
        preparing = launching = false;
        externalWindow = notificationRequest;
        ++generation;
        if (call != null) call.resolve(snapshot(status, token));
    }
    static String reviewError(Throwable error) {
        // Class identity is stable when R8 renames SDK exceptions.
        if (error instanceof RuStoreUserUnauthorizedException) return "unauthorized";
        if (error instanceof RuStoreNotInstalledException) return "not_installed";
        if (error instanceof RuStoreOutdatedException) return "outdated";
        if (error instanceof RuStoreInvalidReviewInfo) return "invalid_info";
        if (error instanceof RuStoreRequestLimitReached) return "rate_limited";
        if (error instanceof RuStoreReviewExists) return "review_exists";
        if (error instanceof RuStoreUserBannedException) return "user_banned";
        if (error instanceof RuStoreApplicationBannedException) return "app_banned";
        return "sdk_error";
    }
    private static String failure(Throwable error) {
        String reason = reviewError(error);
        android.util.Log.i("SolitaireReview", reason);
        return reason;
    }
    @PluginMethod public void prepareReview(PluginCall call) { handler.post(() -> {
        if (!storeInstall()) { call.resolve(snapshot("unsupported_channel", "")); return; }
        if (preparing || externalWindow || !focused() || SolitaireAdsPlugin.fullscreenActive) {
            call.resolve(snapshot("busy", "")); return;
        }
        prepared = null; token = UUID.randomUUID().toString(); preparing = true; pending = call;
        int request = ++generation;
        handler.postDelayed(() -> {
            if (generation == request && preparing) finishReview("prepare_timeout");
        }, 10000);
        try {
            manager = RuStoreReviewManagerFactory.INSTANCE.create(getContext());
            manager.requestReviewFlow().addOnSuccessListener(info -> handler.post(() -> {
                if (request != generation || !preparing) return;
                if (!focused()) { finishReview("background"); return; }
                prepared = info;
                preparedAt = SystemClock.elapsedRealtime();
                finishReview("ready");
            })).addOnFailureListener(error -> handler.post(() -> {
                if (request == generation && preparing) finishReview(failure(error));
            }));
        } catch (RuntimeException error) { finishReview(failure(error)); }
    }); }
    @PluginMethod public void launchReview(PluginCall call) { handler.post(() -> {
        String requested = call.getString("token", "");
        if (!storeInstall() || prepared == null || !token.equals(requested) || externalWindow || !focused() ||
                SolitaireAdsPlugin.fullscreenActive || SystemClock.elapsedRealtime() - preparedAt >= 15000) {
            call.resolve(snapshot("no_launch", requested)); return;
        }
        if (!reviewPrefs().edit().putString("started", token).commit()) {
            call.resolve(snapshot("launch_reservation_error", "")); return;
        }
        ReviewInfo info = prepared;
        prepared = null; pending = call; launching = true; externalWindow = true; leftWindow = false;
        launchAt = SystemClock.elapsedRealtime(); focusedAt = 0;
        int request = ++generation;
        try {
            manager.launchReviewFlow(info).addOnSuccessListener(result -> handler.post(() -> {
                if (request == generation) finishReview("flow_finished");
            })).addOnFailureListener(error -> handler.post(() -> {
                if (request != generation) return;
                String reason = failure(error);
                if (!leftWindow && focused() && !reason.equals("sdk_error"))
                    reviewPrefs().edit().remove("started").commit();
                finishReview(reason);
            }));
            handler.postDelayed(() -> recoverLaunch(request), 500);
        } catch (RuntimeException error) {
            reviewPrefs().edit().remove("started").commit();
            finishReview(failure(error));
        }
    }); }
    private void recoverLaunch(int request) {
        if (request != generation || !launching) return;
        long now = SystemClock.elapsedRealtime();
        if (!focused()) { leftWindow = true; focusedAt = 0; }
        else {
            if (focusedAt == 0) focusedAt = now;
            if (now - focusedAt >= 1500 && (leftWindow || now - launchAt >= 15000)) {
                finishReview(leftWindow ? "recovered_foreground" : "launch_timeout_focused");
                return;
            }
        }
        handler.postDelayed(() -> recoverLaunch(request), 500);
    }
    @PluginMethod public void reviewState(PluginCall call) { handler.post(() -> {
        String requested = call.getString("token", "");
        if (prepared != null && SystemClock.elapsedRealtime() - preparedAt >= 15000) { prepared = null; lastStatus = "prepare_expired"; }
        call.resolve(snapshot(requested.equals(token) ? lastStatus : "recovered_after_restart", requested));
    }); }
    @PluginMethod public void notificationPermission(PluginCall call) {
        SolitaireStoragePlugin.reconcileReminder(getContext(), null, schedule ->
            handler.post(() -> notifyListeners("reminderSchedule", new JSObject().put("schedule", schedule))));
        handler.post(() -> call.resolve(new JSObject().put("granted", SolitaireNotifications.permitted(getContext()))
            .put("foreground", focused()).put("active", notificationRequest)));
    }
    @PluginMethod public void requestNotificationPermission(PluginCall call) { handler.post(() -> {
        if (externalWindow || !focused() || SolitaireAdsPlugin.fullscreenActive) {
            call.resolve(new JSObject().put("granted", false).put("known", false)); return;
        }
        if (Build.VERSION.SDK_INT < 33 || getPermissionState("notifications") == PermissionState.GRANTED) {
            notificationPermission(call); return;
        }
        externalWindow = notificationRequest = true;
        try { requestPermissionForAlias("notifications", call, "notificationResult"); }
        catch (RuntimeException ignored) { notificationResult(call); }
    }); }
    @PermissionCallback private void notificationResult(PluginCall call) {
        notificationRequest = false;
        externalWindow = launching;
        notificationPermission(call);
    }
    @PluginMethod public void notificationEvents(PluginCall call) {
        SolitaireStoragePlugin.notificationEvents(getContext(), call.getLong("after", 0L), rows ->
            handler.post(() -> call.resolve(new JSObject().put("rows", rows))));
    }
    @PluginMethod public void takeNotificationEntry(PluginCall call) { handler.post(() ->
        SolitaireStoragePlugin.takeNotificationEntry(getContext(), getActivity().getIntent(), result ->
            handler.post(() -> call.resolve(new JSObject().put("entry", result))))); }

    @PluginMethod public void openNotificationSettings(PluginCall call) { handler.post(() -> {
        try {
            Intent settings = new Intent(Build.VERSION.SDK_INT >= 26 ?
                android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS : android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            settings.putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, getContext().getPackageName());
            if (Build.VERSION.SDK_INT < 26) settings.setData(android.net.Uri.parse("package:" + getContext().getPackageName()));
            getActivity().startActivity(settings);
            call.resolve();
        } catch (RuntimeException ignored) { call.reject("Notification settings unavailable"); }
    }); }
    @PluginMethod public void takeDailyEntry(PluginCall call) { handler.post(() -> {
        MainActivity host = (MainActivity)getActivity();
        call.resolve(new JSObject().put("entry", SolitaireDailyReminder.takeEntry(getContext(), host.getIntent())));
    }); }
    @PluginMethod public void takeTreasureEntry(PluginCall call) { handler.post(() -> {
        call.resolve(new JSObject().put("entry", SolitaireDailyReminder.takeTreasureEntry(getContext(), getActivity().getIntent())));
    }); }
    @Override protected void handleOnPause() {
        SolitaireStoragePlugin.reconcileReminder(getContext());
        foreground = false;
        if (preparing) finishReview("background");
        if (launching) { leftWindow = true; focusedAt = 0; }
    }
    @Override protected void handleOnResume() { foreground = true; SolitaireStoragePlugin.reconcileReminder(getContext()); }
    @Override protected void handleOnDestroy() {
        foreground = false; notificationRequest = false; prepared = null;
        finishReview("destroyed");
        handler.removeCallbacksAndMessages(null);
    }
}
