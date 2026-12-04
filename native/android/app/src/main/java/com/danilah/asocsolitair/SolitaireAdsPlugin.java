package com.danilah.asocsolitair;

import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.View;
import android.view.Gravity;
import android.widget.FrameLayout;
import com.yandex.mobile.ads.banner.*;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.yandex.mobile.ads.common.*;
import com.yandex.mobile.ads.interstitial.*;
import com.yandex.mobile.ads.rewarded.*;
import org.json.JSONObject;
import java.util.UUID;
import java.math.BigDecimal;
import java.math.RoundingMode;

/** Adapted from Road Lines 180d5b1. All SDK operations and session transitions belong to the main thread. */
@CapacitorPlugin(name = "SolitaireAds")
public class SolitaireAdsPlugin extends Plugin {
    private final Handler handler = new Handler(Looper.getMainLooper());
    static volatile boolean fullscreenActive;
    private boolean ready, destroyed, background, preparing, preparingRewarded;
    private int preloadGeneration, rewardedGeneration;
    private long retryAt, rewardedRetryAt;
    private final AdsInitialization initialization = new AdsInitialization();
    private BannerAdView banner;
    private int bannerWidth;
    private int bannerRequestedHeight;
    private long bannerGeneration, bannerRetryAt;
    private boolean bannerLoaded, bannerWanted;
    private int bannerRequests, bannerLoads, bannerHiddenTransitions;
    private String bannerHiddenReason = "not_requested";
    private InterstitialAdLoader interLoader;
    private RewardedAdLoader rewardLoader;
    private InterstitialAd interstitial;
    private InterstitialReservation<InterstitialAd> reservation;
    private final Runnable preloadRetry = this::prepareInterstitialNow;
    private final Runnable rewardedRetry = this::prepareRewardedNow;
    private final Runnable initializationRetry = this::initializeAds;
    private RewardedAd rewarded;
    private RewardJournal journal, shownJournal;
    private Session session;
    private final android.view.ViewTreeObserver.OnWindowFocusChangeListener focusListener = focused -> {
        Session active = session;
        if (!focused) { suspendBanner("focus"); invalidateReservation("focus"); markPresentationAway(active); }
        else if (active != null) {
            checkPresentation(active);
            handler.postDelayed(() -> checkPresentation(active), FOREGROUND_SETTLE_MS);
        } else { restoreBanner(); preloadAds(); }
    };
    private static final long FOREGROUND_SETTLE_MS = 1200;
    private static final class Session {
        final PluginCall call;
        final String kind, placement, attempt, mode, dealId, opportunity;
        final String id = UUID.randomUUID().toString();
        boolean invoked, shown, earned, resolved, wentAway, dismissed;
        // Memory capture ownership/rejection is distinct from the worker's durable receipt.
        RevenueDelivery.Capture impressionCapture;
        long invokedAt, focusedAt = -1;
        Session(PluginCall call, String kind, String placement, String attempt, String mode, String dealId) {
            this.call = call; this.kind = kind; this.placement = placement; this.attempt = attempt; this.mode = mode; this.dealId = dealId;
            String token = call.getString("opportunity", "");
            this.opportunity = token.matches("[a-zA-Z0-9_-]{1,80}") ? token : "";
        }
    }
    @Override public void load() {
        journal = new RewardJournal(getContext(), "solitaire-earned-v1.json");
        shownJournal = new RewardJournal(getContext(), "solitaire-shown-v1.json");
        getActivity().getWindow().getDecorView().getViewTreeObserver().addOnWindowFocusChangeListener(focusListener);
        handler.post(this::initializeAds);
    }
    private void initializeAds() {
        if (destroyed || ready || background || BuildConfig.AD_MODE.equals("disabled")) return;
        long now = SystemClock.elapsedRealtime();
        long token = initialization.begin(now);
        if (token == 0) { scheduleInitializationRetry(); return; }
        event("interstitial", "init_request");
        Runnable watchdog = () -> {
            if (!destroyed && initialization.timeout(token, SystemClock.elapsedRealtime())) {
                event("interstitial", "init_timeout", null, "callback_pending");
                scheduleInitializationRetry();
            }
        };
        handler.postDelayed(watchdog, 15_000);
        try {
            YandexAds.setLocationTracking(false);
            YandexAds.initialize(getContext(), () -> handler.post(() -> {
                if (destroyed || !initialization.takeCallback(token)) return;
                handler.removeCallbacks(watchdog);
                handler.removeCallbacks(initializationRetry);
                try {
                    InterstitialAdLoader inter = new InterstitialAdLoader(getContext());
                    RewardedAdLoader reward = new RewardedAdLoader(getContext());
                    interLoader = inter;
                    rewardLoader = reward;
                } catch (RuntimeException error) { retryInitialization(); return; }
                ready = true;
                event("interstitial", "initialized");
                restoreBanner(); preloadAds();
            }));
        } catch (RuntimeException error) {
            handler.removeCallbacks(watchdog);
            retryInitialization();
        }
    }
    private void retryInitialization() {
        event("interstitial", "init_error", null, "sdk_exception");
        initialization.retryAfterFailure(SystemClock.elapsedRealtime());
        scheduleInitializationRetry();
    }
    private void scheduleInitializationRetry() {
        long delay = initialization.delay(SystemClock.elapsedRealtime());
        if (delay == 0) return;
        handler.removeCallbacks(initializationRetry);
        handler.postDelayed(initializationRetry, delay);
    }
    private void preloadAds() {
        if (!ready) { initializeAds(); return; }
        prepareInterstitialNow();
        prepareRewardedNow();
    }
    private String unit(String kind) {
        return kind.equals("banner") ? BuildConfig.BANNER_AD_UNIT_ID : kind.equals("rewarded") ? BuildConfig.REWARDED_AD_UNIT_ID : BuildConfig.INTERSTITIAL_AD_UNIT_ID;
    }
    private boolean available(String kind) { return ready && !destroyed && !unit(kind).isEmpty(); }
    private void event(String kind, String phase) {
        String placement = session != null && session.kind.equals(kind) ? session.placement : null;
        event(kind, phase, placement);
    }
    private void event(String kind, String phase, @Nullable String placement) {
        event(kind, phase, placement, null);
    }
    private void event(String kind, String phase, @Nullable String placement, @Nullable String reason) {
        if (destroyed) return;
        if (BuildConfig.AD_MODE.equals("test"))
            android.util.Log.d("SolitaireAds", kind + " " + (placement == null ? "shared" : placement) + " " + phase + (reason == null ? "" : " reason=" + reason));
        JSObject e = new JSObject(); e.put("kind", kind); e.put("phase", phase);
        if (placement != null) e.put("placement", placement);
        if (reason != null) e.put("reason", reason);
        if (session != null && session.kind.equals(kind) && !session.opportunity.isEmpty()) {
            e.put("opportunity", session.opportunity);
            if (session.invoked) e.put("elapsedMs", SystemClock.elapsedRealtime() - session.invokedAt);
        }
        notifyListeners("adEvent", e);
    }
    private void impression(Session s, @Nullable ImpressionData data) {
        if (session != s || s.impressionCapture != null) return;
        s.impressionCapture = recordImpression(s.kind, s.placement, s.id, data);
    }
    private RevenueDelivery.Capture recordImpression(String kind, String placement, String id, @Nullable ImpressionData data) {
        event(kind, "impression", placement);
        if (!BuildConfig.AD_MODE.equals("live") || !BuildConfig.CAMPAIGN_ADS_APPROVED || destroyed || data == null) return null;
        try {
            JSONObject raw = new JSONObject(data.getRawData());
            String currency = raw.optString("currency");
            BigDecimal revenue = new BigDecimal(raw.getString("revenue"));
            if (revenue.signum() < 0) return null;
            long micros = revenue.movePointRight(6)
                .setScale(0, RoundingMode.HALF_UP).longValueExact();
            if (!currency.matches("[A-Z]{3}") || micros < 0 || micros > 9007199254740991L) return null;
            RevenueDelivery delivery = SolitaireApplication.revenue;
            if (delivery == null) return null;
            JSONObject value = new JSONObject();
            value.put("schema", 1); value.put("deliveryId", id); value.put("format", kind);
            value.put("placement", placement); value.put("micros", micros); value.put("currency", currency);
            value.put("provider", "yandex-mobile-ads"); value.put("sdk", "8.6.0");
            value.put("sdkMode", BuildConfig.AD_MODE); value.put("build", BuildConfig.VERSION_NAME);
            value.put("policy", BuildConfig.ADVERTISING_POLICY);
            RevenueDelivery.Capture result = delivery.receive(id, value.toString());
            if (result == RevenueDelivery.Capture.CAPTURED) event(kind, "revenue_intake_pending");
            if (result == RevenueDelivery.Capture.INTAKE_FULL) event(kind, "revenue_intake_full");
            if (result == RevenueDelivery.Capture.INVALID) event(kind, "revenue_intake_invalid");
            return result;
        } catch (Exception ignored) { /* The SDK did not provide a usable paid impression. */ }
        return null;
    }
    @PluginMethod public void status(PluginCall call) { handler.post(() -> {
        JSObject result = new JSObject(); result.put("ready", ready); result.put("mode", BuildConfig.AD_MODE); result.put("campaignApproved", BuildConfig.CAMPAIGN_ADS_APPROVED); result.put("livesApproved", BuildConfig.CAMPAIGN_LIVES_ADS_APPROVED); result.put("offersApproved", BuildConfig.REWARD_OFFERS_ADS_APPROVED);
        RevenueDelivery delivery = SolitaireApplication.revenue;
        if (delivery != null) {
            RevenueDelivery.Diagnostics diagnostics = delivery.diagnostics();
            JSObject revenue = new JSObject();
            revenue.put("intakePending", diagnostics.intakePending); revenue.put("intakeErrors", diagnostics.intakeErrors);
            revenue.put("intakeDropped", diagnostics.intakeDropped); revenue.put("queueDropped", diagnostics.queueDropped);
            revenue.put("durableAccepted", diagnostics.durableAccepted); revenue.put("durableDuplicates", diagnostics.durableDuplicates);
            result.put("revenueProcess", revenue);
        }
        result.put("build", BuildConfig.VERSION_NAME);
        result.put("interstitialLoaded", interstitial != null && (session == null || !session.kind.equals("interstitial")));
        result.put("rewardedLoaded", rewarded != null && (session == null || !session.kind.equals("rewarded")));
        result.put("rewardedLoading", preparingRewarded);
        result.put("interstitialLoading", preparing);
        result.put("banner", available("banner")); result.put("rewarded", available("rewarded")); result.put("interstitial", available("interstitial")); call.resolve(result);
    }); }
    @PluginMethod public void prepareInterstitial(PluginCall call) { handler.post(() -> {
        call.resolve();
        preloadAds();
    }); }
    private void retryInterstitial() {
        handler.removeCallbacks(preloadRetry);
        if (!destroyed) handler.postDelayed(preloadRetry, Math.max(1, retryAt - SystemClock.elapsedRealtime()));
    }
    private void prepareInterstitialNow() {
        if (!available("interstitial") || preparing || interstitial != null || reservation != null || session != null || background || !getActivity().hasWindowFocus()) return;
        if (SystemClock.elapsedRealtime() < retryAt) { retryInterstitial(); return; }
        final int generation = ++preloadGeneration;
        preparing = true; event("interstitial", "request");
        Runnable timeout = () -> {
            if (!preparing || generation != preloadGeneration) return;
            preparing = false; preloadGeneration++; retryAt = SystemClock.elapsedRealtime() + 30000;
            interLoader.cancelLoading(); diagnostic("interstitial", "load_error", "watchdog", generation); retryInterstitial();
        };
        handler.postDelayed(timeout, 15000);
        try {
            interLoader.loadAd(new AdRequest.Builder(unit("interstitial")).build(), new InterstitialAdLoadListener() {
                public void onAdLoaded(@NonNull InterstitialAd ad) {
                    if (destroyed || generation != preloadGeneration) { ad.setAdEventListener(null); return; }
                    handler.removeCallbacks(timeout); preparing = false; interstitial = ad; event("interstitial", "loaded");
                }
                public void onAdFailedToLoad(@NonNull AdRequestError error) {
                    if (destroyed || generation != preloadGeneration) return;
                    handler.removeCallbacks(timeout); preparing = false; retryAt = SystemClock.elapsedRealtime() + 30000;
                    diagnostic("interstitial", "load_error", "sdk_" + error.getCode(), generation); retryInterstitial();
                }
            });
        } catch (RuntimeException error) { timeout.run(); }
    }
    private void prepareRewardedNow() {
        if (!available("rewarded") || preparingRewarded || rewarded != null || session != null || background) return;
        long delay = rewardedRetryAt - SystemClock.elapsedRealtime();
        if (delay > 0) {
            handler.removeCallbacks(rewardedRetry);
            handler.postDelayed(rewardedRetry, delay);
            return;
        }
        int generation = ++rewardedGeneration;
        preparingRewarded = true;
        diagnostic("rewarded", "request", "preload", generation);
        Runnable timeout = () -> {
            if (!preparingRewarded || generation != rewardedGeneration) return;
            ++rewardedGeneration;
            try { rewardLoader.cancelLoading(); }
            finally { retryRewarded("watchdog", generation); }
        };
        handler.postDelayed(timeout, 15000);
        try {
            rewardLoader.loadAd(new AdRequest.Builder(unit("rewarded")).build(), new RewardedAdLoadListener() {
                public void onAdLoaded(@NonNull RewardedAd ad) {
                    if (destroyed || generation != rewardedGeneration) { ad.setAdEventListener(null); return; }
                    handler.removeCallbacks(timeout);
                    preparingRewarded = false;
                    rewarded = ad;
                    event("rewarded", "loaded");
                }
                public void onAdFailedToLoad(@NonNull AdRequestError error) {
                    if (destroyed || generation != rewardedGeneration) return;
                    handler.removeCallbacks(timeout);
                    retryRewarded("sdk_" + error.getCode(), generation);
                }
            });
        } catch (RuntimeException error) { timeout.run(); }
    }
    private void retryRewarded(String reason, int generation) {
        preparingRewarded = false;
        rewardedRetryAt = SystemClock.elapsedRealtime() + 30000;
        diagnostic("rewarded", "load_error", reason, generation);
        handler.removeCallbacks(rewardedRetry);
        if (!destroyed) handler.postDelayed(rewardedRetry, 30000);
    }
    private void diagnostic(String kind, String phase, String reason, int generation) {
        event(kind, phase, session != null && session.kind.equals(kind) ? session.placement : null, reason);
        if (BuildConfig.AD_MODE.equals("test")) {
            JSObject row = new JSObject(); row.put("kind", kind); row.put("stage", phase); row.put("reason", reason);
            row.put("generation", generation); row.put("elapsedMs", SystemClock.elapsedRealtime());
            android.util.Log.d("SolitaireAds", "diagnostic " + row);
        }
    }
    private boolean journalsIdle() {
        try { return journal.pending() == null && shownJournal.pending() == null; }
        catch (Exception error) { return false; }
    }
    private void invalidateReservation(String reason) {
        InterstitialReservation<InterstitialAd> old = reservation;
        if (old == null) return;
        reservation = null; old.cancel(); old.ad.setAdEventListener(null); preloadGeneration++;
        retryAt = Math.max(retryAt, SystemClock.elapsedRealtime() + 30000); retryInterstitial();
        JSObject e = new JSObject(); e.put("kind", "interstitial"); e.put("phase", "reservation_invalidated");
        e.put("placement", old.placement); e.put("reservationToken", old.token); e.put("reason", reason);
        notifyListeners("adEvent", e);
        diagnostic("interstitial", "reservation_released", reason, old.generation);
    }
    @PluginMethod public void reserveInterstitial(PluginCall call) { handler.post(() -> {
        String placement = call.getString("placement", ""), attempt = call.getString("attempt", "");
        String dealId = call.getString("dealId", ""), mode = call.getString("mode", "");
        String reason = !placement.equals("ads-break") || (!mode.equals("campaign") && !mode.equals("daily")) ||
            !attempt.matches("[a-zA-Z0-9_-]{1,100}") || !dealId.matches("[a-zA-Z0-9_-]{1,160}") ? "identity" :
            !BuildConfig.AD_MODE.equals("test") && !BuildConfig.CAMPAIGN_ADS_APPROVED ? "policy" :
            !available("interstitial") ? "disabled" : background || !getActivity().hasWindowFocus() ? "focus" :
            session != null || SolitaireEngagementPlugin.externalWindow || reservation != null ? "busy" : !journalsIdle() ? "journal" : interstitial == null ? "not_loaded" : null;
        if (reason != null) {
            JSObject result = new JSObject(); result.put("ready", false); result.put("reason", reason); call.resolve(result);
            diagnostic("interstitial", "reserve_denied", reason, preloadGeneration); return;
        }
        InterstitialReservation<InterstitialAd> held = new InterstitialReservation<>(interstitial, preloadGeneration,
            placement, attempt, dealId, mode, SystemClock.elapsedRealtime());
        reservation = held; interstitial = null;
        handler.postDelayed(() -> { if (reservation == held) invalidateReservation("expired"); }, InterstitialReservation.TTL_MS);
        JSObject result = new JSObject(); result.put("ready", true); result.put("token", held.token);
        result.put("generation", held.generation); result.put("expiresInMs", InterstitialReservation.TTL_MS); call.resolve(result);
        diagnostic("interstitial", "reserved", "ready", held.generation);
    }); }
    @PluginMethod public void releaseInterstitialReservation(PluginCall call) { handler.post(() -> {
        if (reservation != null && reservation.token.equals(call.getString("token", ""))) invalidateReservation("released");
        call.resolve();
    }); }
    @PluginMethod public void discardInterstitial(PluginCall call) { handler.post(() -> {
        if (session == null) {
            invalidateReservation("discarded");
            preloadGeneration++;
            if (preparing && interLoader != null) interLoader.cancelLoading();
            preparing = false;
            if (interstitial != null) interstitial.setAdEventListener(null);
            interstitial = null;
            retryAt = Math.max(retryAt, SystemClock.elapsedRealtime() + 30000); retryInterstitial();
            event("interstitial", "discarded");
        }
        call.resolve();
    }); }
    @PluginMethod public void show(PluginCall call) { handler.post(() -> {
        String kind = call.getString("kind", ""), placement = call.getString("placement", "");
        String attempt = call.getString("attempt", ""), mode = call.getString("mode", "");
        String dealId = call.getString("dealId", "");
        boolean testMode = BuildConfig.AD_MODE.equals("test");
        boolean offerAllowed = (testMode || BuildConfig.REWARD_OFFERS_ADS_APPROVED) && mode.equals("campaign") &&
            (placement.equals("win-double") || placement.equals("win-triple") || placement.equals("win-fivefold") ||
             placement.equals("win-flat") || placement.equals("shop-free-coins") || placement.equals("rewarded-theme"));
        boolean pauseAllowed = (testMode || BuildConfig.CAMPAIGN_ADS_APPROVED) && placement.equals("ads-break");
        boolean campaignExtra = (testMode || BuildConfig.CAMPAIGN_ADS_APPROVED) && mode.equals("campaign");
        boolean campaignInterstitial = campaignExtra && (placement.equals("menu") || placement.equals("level-start") ||
            placement.equals("level-end") || placement.equals("theme"));
        boolean rewardPlacement = ((testMode || BuildConfig.CAMPAIGN_LIVES_ADS_APPROVED) && mode.equals("campaign") && placement.equals("life-refill")) || (campaignExtra && placement.equals("coffee-break")) || offerAllowed || placement.equals("hint") || placement.equals("undo") || placement.equals("continue") ||
            (testMode && mode.equals("campaign") && placement.equals("treasure-step")) ||
            (mode.equals("campaign") && (placement.equals("bonus-foundation") || placement.equals("bonus-tableau")));
        if ((!kind.equals("interstitial") && !kind.equals("rewarded")) ||
            !attempt.matches("[a-zA-Z0-9_-]{1,100}") || !dealId.matches("[a-zA-Z0-9_-]{1,160}") || (!mode.equals("campaign") && !mode.equals("daily")) ||
            (kind.equals("rewarded") ? !rewardPlacement : (!pauseAllowed && !campaignInterstitial && (!placement.equals("continue") || !mode.equals("campaign"))))) {
            declineReservedShow(call, "identity_or_policy"); return;
        }
        String denial = !available(kind) ? "sdk_unavailable" : session != null || SolitaireEngagementPlugin.externalWindow ? "fullscreen_busy" :
            background || !getActivity().hasWindowFocus() ? "focus" : null;
        if (denial != null) { declineReservedShow(call, denial); return; }
        try { if (journal.pending() != null || shownJournal.pending() != null) { declineReservedShow(call, "journal"); return; } }
        catch (Exception error) { declineReservedShow(call, "journal_error"); return; }
        String token = call.getString("reservationToken", "");
        if (reservation != null || !token.isEmpty()) {
            InterstitialReservation<InterstitialAd> held = reservation;
            InterstitialAd owned = held == null || !kind.equals("interstitial") ? null : held.consume(token,
                call.getInt("reservationGeneration", -1), placement, attempt, dealId, mode, SystemClock.elapsedRealtime());
            if (owned == null) { declineReservedShow(call, "reservation_stale"); return; }
            reservation = null; interstitial = owned;
        }
        if (kind.equals("interstitial") ? interstitial == null : rewarded == null) {
            declineReservedShow(call, "not_loaded");
            preloadAds();
            return;
        }
        Session s = new Session(call, kind, placement, attempt, mode, dealId);
        session = s; fullscreenActive = true;
        suspendBanner("fullscreen");
        event(kind, "presenting");
        try {
            if (kind.equals("interstitial")) {
                interstitial.setAdEventListener(new InterstitialAdEventListener() {
                    public void onAdShown() { shown(s); }
                    public void onAdFailedToShow(@NonNull AdError error) { if (session == s) { event(kind, "show_error"); finish(s, "error"); } }
                    public void onAdDismissed() { if (session == s) { event(kind, "dismiss"); finish(s, "dismissed"); } }
                    public void onAdClicked() {}
                    public void onAdImpression(@Nullable ImpressionData data) { impression(s, data); }
                });
                beforeShow(s);
                interstitial.show(getActivity());
            } else displayRewarded(s);
        } catch (RuntimeException error) { event(kind, "show_error"); finish(s, "error"); }
    }); }
    private void declineReservedShow(PluginCall call, String reason) {
        if (reservation != null && reservation.token.equals(call.getString("reservationToken", ""))) invalidateReservation(reason);
        String kind = call.getString("kind", "");
        if (kind.equals("rewarded") || kind.equals("interstitial"))
            event(kind, "show_denied", call.getString("placement", ""), reason);
        JSObject result = new JSObject();
        result.put("shown", false); result.put("outcome", "unavailable"); result.put("terminalNoReward", true); result.put("reason", reason);
        call.resolve(result);
    }
    private void beforeShow(Session s) {
        s.invoked = true; s.invokedAt = SystemClock.elapsedRealtime();
        handler.postDelayed(() -> checkPresentation(s), 8000);
    }
    private void markPresentationAway(@Nullable Session s) {
        if (s == null || !s.invoked) return;
        s.wentAway = true;
        s.focusedAt = -1;
    }
    private boolean presentationForeground() {
        return !destroyed && !background && getActivity().hasWindowFocus() && getBridge().getWebView().hasWindowFocus();
    }
    private void checkPresentation(Session s) {
        if (session != s || !s.invoked || s.resolved || !presentationForeground()) return;
        long now = SystemClock.elapsedRealtime();
        if (s.focusedAt < 0) s.focusedAt = now;
        boolean returned = s.wentAway && now - s.focusedAt >= FOREGROUND_SETTLE_MS;
        if (s.shown ? !returned : now - s.invokedAt < 8000) return;
        // Release presentation only. The SDK still owns the native session, so
        // late callbacks can persist their records and no second ad can start.
        s.resolved = true;
        event(s.kind, "foreground_recovered", s.placement);
        JSObject result = new JSObject();
        result.put("shown", s.shown); result.put("outcome", "error"); result.put("pendingTerminal", true);
        s.call.resolve(result);
    }
    @PluginMethod public void fullscreenState(PluginCall call) { handler.post(() -> {
        Session active = session;
        if (active != null) checkPresentation(active);
        JSObject result = new JSObject();
        result.put("foreground", presentationForeground());
        result.put("session", active == null ? "idle" : active.resolved ? "awaiting-terminal" : "active");
        result.put("shown", active != null && active.shown);
        call.resolve(result);
    }); }
    private JSONObject sessionIdentity(Session s) throws org.json.JSONException {
        JSONObject event = new JSONObject();
        event.put("schema", 1); event.put("id", s.id);
        event.put("placement", s.placement); event.put("attempt", s.attempt);
        event.put("mode", s.mode); event.put("dealId", s.dealId);
        if (!s.opportunity.isEmpty()) event.put("opportunity", s.opportunity);
        return event;
    }
    private void shown(Session s) {
        if (session != s || !s.invoked || s.shown) return;
        s.shown = true;
        try {
            JSONObject notice = sessionIdentity(s);
            notice.put("kind", s.kind);
            notice.put("shownAt", System.currentTimeMillis());
            shownJournal.record(notice);
        } catch (Exception ignored) { /* Keep the exact unconfirmed notice for retry. */ }
        event(s.kind, "show");
    }
    private void displayRewarded(Session s) {
        rewarded.setAdEventListener(new RewardedAdEventListener() {
            public void onAdShown() { shown(s); }
            public void onAdFailedToShow(@NonNull AdError error) { if (session == s) { event(s.kind, "show_error"); finish(s, "error"); } }
            public void onAdDismissed() {
                if (session != s || s.dismissed) return;
                s.dismissed = true;
                event(s.kind, "dismiss");
                if (s.earned) finish(s, "dismissed");
                else handler.postDelayed(() -> finish(s, "dismissed"), FOREGROUND_SETTLE_MS);
            }
            public void onAdClicked() {}
            public void onAdImpression(@Nullable ImpressionData data) { impression(s, data); }
            public void onRewarded(@NonNull Reward reward) {
                if (session != s || s.earned) return;
                s.earned = true;
                try {
                    journal.record(sessionIdentity(s)); event(s.kind, "earned");
                } catch (Exception error) { event(s.kind, "receipt_pending"); }
                if (s.dismissed) finish(s, "dismissed");
            }
        });
        beforeShow(s);
        try { rewarded.show(getActivity()); }
        catch (RuntimeException error) { event(s.kind, "show_error"); finish(s, "error"); }
    }
    @PluginMethod public void pending(PluginCall call) { handler.post(() -> {
        try {
            JSONObject receipt = journal.pending(); JSArray receipts = new JSArray(); if (receipt != null) receipts.put(receipt);
            JSObject result = new JSObject(); result.put("receipts", receipts);
            if (session != null && session.placement.equals("life-refill")) {
                JSObject active = new JSObject();
                active.put("id", session.attempt); active.put("dealId", session.dealId);
                result.put("activeLife", active);
            } else {
                result.put("activeLife", JSONObject.NULL);
            }
            call.resolve(result);
        } catch (Exception error) { call.reject("Earned receipt storage unavailable"); }
    }); }
    @PluginMethod public void acknowledge(PluginCall call) { handler.post(() -> {
        try { journal.acknowledge(call.getString("id", "")); call.resolve(); }
        catch (Exception error) { call.reject("Earned receipt acknowledgement failed"); }
    }); }
    @PluginMethod public void rewardOfferIdle(PluginCall call) { handler.post(() -> {
        try {
            JSObject result = new JSObject();
            result.put("idle", session == null && journal.pending() == null && shownJournal.pending() == null);
            call.resolve(result);
        } catch (Exception error) { call.reject("Ad journals unavailable"); }
    }); }
    @PluginMethod public void pendingShown(PluginCall call) { handler.post(() -> {
        try {
            JSONObject notice = shownJournal.pending();
            JSObject result = new JSObject();
            result.put("shown", notice == null ? JSONObject.NULL : notice);
            call.resolve(result);
        } catch (Exception error) { call.reject("Fullscreen display storage unavailable"); }
    }); }
    @PluginMethod public void acknowledgeShown(PluginCall call) { handler.post(() -> {
        try { shownJournal.acknowledge(call.getString("id", "")); call.resolve(); }
        catch (Exception error) { call.reject("Fullscreen display acknowledgement failed"); }
    }); }
    @PluginMethod public void cancelPending(PluginCall call) { handler.post(() -> {
        // Never guess that a displayed SDK screen has closed.
        if (session != null && !session.invoked) finish(session, "cancelled");
        call.resolve();
    }); }
    private void resolve(PluginCall call, boolean shown, String outcome) {
        resolve(call, shown, outcome, false);
    }
    private void resolve(PluginCall call, boolean shown, String outcome, boolean terminalNoReward) {
        JSObject result = new JSObject(); result.put("shown", shown); result.put("outcome", outcome);
        if (terminalNoReward) result.put("terminalNoReward", true);
        call.resolve(result);
    }
    private void finish(Session s, String outcome) {
        if (session != s) return;
        session = null; fullscreenActive = false;
        if (rewarded != null && s.kind.equals("rewarded")) { rewarded.setAdEventListener(null); rewarded = null; }
        if (interstitial != null && s.kind.equals("interstitial")) { interstitial.setAdEventListener(null); interstitial = null; }
        if (!s.resolved) resolve(s.call, s.shown, outcome, !s.earned && (!s.invoked || !s.shown || outcome.equals("dismissed")));
        restoreBanner(); preloadAds();
    }
    @PluginMethod public void measureBanner(PluginCall call) { handler.post(() -> {
        if (!available("banner") || background || session!=null || !getActivity().hasWindowFocus()) { call.resolve(); return; }
        try {
            View web=getBridge().getWebView(); FrameLayout parent=(FrameLayout)getActivity().findViewById(android.R.id.content);
            double viewport=call.getDouble("viewportWidth",0.0), slot=call.getDouble("slotWidth",0.0), left=call.getDouble("slotX",0.0);
            if (!Double.isFinite(viewport) || !Double.isFinite(slot) || !Double.isFinite(left) ||
                viewport<=0 || slot<=0 || left<0 || left+slot>viewport || web.getWidth()<=0) { call.resolve(); return; }
            // Match the kit's inward edge rounding, including centered or padded slots.
            double scale=web.getWidth()/viewport;
            int width=(int)Math.floor((left+slot)*scale)-(int)Math.ceil(left*scale);
            if (width<=0) { call.resolve(); return; }
            if (banner==null || width!=bannerWidth) {
                if (banner != null) destroyBanner();
                bannerWidth=width;
                banner=new BannerAdView(getActivity());
                int dp=(int)Math.floor(width/getContext().getResources().getDisplayMetrics().density);
                // Reuse the working seeds-bits compact creative. Request the
                // real SDK height; never crop a taller sticky banner to50dp.
                BannerAdSize size=BannerAdSize.inline(getContext(),dp,50);
                bannerRequestedHeight=size.getHeightInPixels(getContext());
                banner.setAdSize(size);
                banner.measure(View.MeasureSpec.makeMeasureSpec(width,View.MeasureSpec.EXACTLY),View.MeasureSpec.makeMeasureSpec(0,View.MeasureSpec.UNSPECIFIED));
            }
            // An unattached, unloaded BannerAdView can measure0. The SDK's
            // requested size is available before load (as in seeds-bits), so
            // placement and the first request must not depend on its content.
            int h=bannerRequestedHeight;
            if (h<=0) { diagnostic("banner","measure_deferred","sdk_size_zero",(int)Math.min(Integer.MAX_VALUE,bannerGeneration));call.resolve(); return; }
            int[] w=new int[2],p=new int[2]; web.getLocationOnScreen(w); parent.getLocationOnScreen(p);
            JSObject o=new JSObject();
            o.put("webView",rect(w[0]-p[0],w[1]-p[1],web.getWidth(),web.getHeight()));
            JSObject root=new JSObject(); root.put("width",parent.getWidth()); root.put("height",parent.getHeight()); o.put("root",root);
            JSObject padding=new JSObject(); padding.put("left",parent.getPaddingLeft()); padding.put("top",parent.getPaddingTop()); o.put("parentPadding",padding);
            JSObject safe=new JSObject(); safe.put("left",parent.getPaddingLeft()); safe.put("top",parent.getPaddingTop()); safe.put("right",parent.getPaddingRight()); safe.put("bottom",parent.getPaddingBottom()); o.put("safeInsets",safe);
            o.put("adHeight",h);
            if (BuildConfig.AD_MODE.equals("test"))
                android.util.Log.d("SolitaireAds", "banner measure cssViewport=" + viewport + " cssSlotX=" + left +
                        " cssSlotWidth=" + slot + " nativeWidth=" + width + " nativeHeight=" + h + " prelayoutHeight=" + banner.getMeasuredHeight() + " density=" +
                        getContext().getResources().getDisplayMetrics().density + " web=" + o.optJSONObject("webView") + " safe=" + safe);
            call.resolve(o);
        } catch (Exception e) { call.reject("Banner measurement failed"); }
    }); }
    private JSObject rect(int x,int y,int width,int height) { JSObject r=new JSObject(); r.put("x",x);r.put("y",y);r.put("width",width);r.put("height",height);return r; }
    static long bannerCounter(Object value) { return BridgeNumbers.counter(value); }
    @PluginMethod public void placeBanner(PluginCall call) { handler.post(() -> {
        long generation = bannerCounter(call.getData().opt("generation"));
        if (generation < 0) { call.reject("Invalid banner generation"); return; }
        if (generation <= bannerGeneration) { bannerPlacementResult(call,false,"stale"); return; }
        bannerGeneration = generation;
        JSObject placement=call.getObject("placement");
        if (banner==null || placement==null || !placement.optString("kind").equals("place") ||
                background || session!=null || destroyed || !getActivity().hasWindowFocus()) { bannerPlacementResult(call,false,"native_state"); return; }
        try {
            JSONObject r=placement.getJSONObject("rect"); FrameLayout parent=(FrameLayout)getActivity().findViewById(android.R.id.content);
            int x=r.getInt("x"),y=r.getInt("y"),width=r.getInt("width"),height=r.getInt("height");
            View web=getBridge().getWebView(); int[] w=new int[2],p=new int[2]; web.getLocationOnScreen(w);parent.getLocationOnScreen(p);
            if (width<=0 || height<=0 || x<parent.getPaddingLeft() || y<parent.getPaddingTop() || x+width>parent.getWidth()-parent.getPaddingRight() || y+height>parent.getHeight()-parent.getPaddingBottom() || x<w[0]-p[0] || y<w[1]-p[1] || x+width>w[0]-p[0]+web.getWidth() || y+height>w[1]-p[1]+web.getHeight() || width!=bannerWidth || height<Math.max(bannerRequestedHeight,banner.getMeasuredHeight())) { hide(); bannerPlacementResult(call,false,"bounds");return; }
            FrameLayout.LayoutParams lp=new FrameLayout.LayoutParams(width,height,Gravity.TOP|Gravity.LEFT);
            lp.leftMargin=x-parent.getPaddingLeft();lp.topMargin=y-parent.getPaddingTop();
            if (banner.getParent()==null) parent.addView(banner,lp);
            else if (banner.getLayoutParams() instanceof FrameLayout.LayoutParams) {
                FrameLayout.LayoutParams previous = (FrameLayout.LayoutParams) banner.getLayoutParams();
                if (previous.width != lp.width || previous.height != lp.height ||
                        previous.leftMargin != lp.leftMargin || previous.topMargin != lp.topMargin) banner.setLayoutParams(lp);
            }
            bannerWanted=true;restoreBanner();
            if (BuildConfig.AD_MODE.equals("test"))
                android.util.Log.d("SolitaireAds", "banner placed generation=" + generation +
                        " view=" + System.identityHashCode(banner) + " rect=" + r);
            if (!bannerLoaded && android.os.SystemClock.elapsedRealtime()>=bannerRetryAt) {
                bannerRetryAt=Long.MAX_VALUE; final BannerAdView target=banner;
                target.setBannerAdEventListener(new BannerAdEventListener() {
                    public void onAdLoaded() { if (banner!=target || destroyed) return; bannerLoaded=true;bannerLoads++;restoreBanner();event("banner","loaded"); }
                    public void onAdFailedToLoad(@NonNull AdRequestError error) {
                        if (banner!=target || destroyed) return;
                        bannerRetryAt=SystemClock.elapsedRealtime()+60000;
                        diagnostic("banner","load_error","sdk_"+error.getCode(),(int)Math.min(Integer.MAX_VALUE,bannerGeneration));
                    }
                    public void onAdClicked() {}
                    public void onImpression(@Nullable ImpressionData data) { if (banner==target) recordImpression("banner", "campaign-banner", UUID.randomUUID().toString(), data); }
                });
                bannerRequests++;event("banner","request");
                handler.postDelayed(() -> {
                    if (banner != target || bannerLoaded || bannerRetryAt != Long.MAX_VALUE || destroyed) return;
                    destroyBanner();
                    bannerRetryAt = SystemClock.elapsedRealtime() + 30000;
                    diagnostic("banner", "load_error", "watchdog", (int)Math.min(Integer.MAX_VALUE,bannerGeneration));
                }, 15000);
                try { target.loadAd(new AdRequest.Builder(unit("banner")).build()); }
                catch (RuntimeException error) {
                    bannerRetryAt = SystemClock.elapsedRealtime() + 30000;
                    diagnostic("banner", "load_error", "request_exception", (int)Math.min(Integer.MAX_VALUE,bannerGeneration));
                }
            }
            bannerPlacementResult(call,true,"");
        } catch (Exception e) { hide();call.reject("Banner placement failed"); }
    }); }
    private void bannerPlacementResult(PluginCall call, boolean applied, String reason) {
        JSObject result = new JSObject(); result.put("applied",applied); result.put("reason",reason); call.resolve(result);
        if (!applied) diagnostic("banner","placement_deferred",reason,(int)Math.min(Integer.MAX_VALUE,bannerGeneration));
    }
    private void suspendBanner(String reason) {
        bannerHiddenReason = reason;
        setBannerVisibility(false);
    }
    private void setBannerVisibility(boolean visible) {
        if (banner == null) return;
        if (!visible && banner.getVisibility() == View.VISIBLE && bannerLoaded && BuildConfig.AD_MODE.equals("test"))
            bannerHiddenTransitions++;
        banner.setVisibility(visible ? View.VISIBLE : View.INVISIBLE);
    }
    private void restoreBanner() {
        if (banner == null) return;
        boolean visible = bannerWanted && bannerLoaded && !destroyed && !background && session == null && getActivity().hasWindowFocus();
        setBannerVisibility(visible);
        if (visible) bannerHiddenReason = "";
    }
    private void hide() { bannerWanted=false; suspendBanner("web_hidden"); }
    /** Actual native view diagnostics, independent of the web reservation. Demo-only. */
    @PluginMethod public void bannerDiagnostics(PluginCall call) { handler.post(() -> {
        if (!BuildConfig.AD_MODE.equals("test")) { call.reject("Demo diagnostics only"); return; }
        android.graphics.Rect visible = new android.graphics.Rect();
        JSObject result = new JSObject(); result.put("requested",bannerWanted); result.put("loaded",bannerLoaded);
        result.put("visible",banner != null && banner.isShown() && banner.getGlobalVisibleRect(visible));
        result.put("rect",rect(visible.left,visible.top,visible.width(),visible.height()));
        result.put("view",banner == null ? 0 : System.identityHashCode(banner)); result.put("requests",bannerRequests);
        result.put("loads",bannerLoads); result.put("generation",bannerGeneration); result.put("reason",bannerHiddenReason);
        result.put("hiddenTransitions",bannerHiddenTransitions);
        result.put("requestedHeight",bannerRequestedHeight);result.put("measuredHeight",banner==null?0:banner.getMeasuredHeight());
        result.put("foreground",!background); result.put("focused",getActivity().hasWindowFocus());
        result.put("sdkMode",BuildConfig.AD_MODE); result.put("packageId",getContext().getPackageName());
        result.put("version",BuildConfig.VERSION_NAME); result.put("versionCode",BuildConfig.VERSION_CODE);
        result.put("elapsedMs",SystemClock.elapsedRealtime()); call.resolve(result);
    }); }
    @PluginMethod public void hideBanner(PluginCall call) { handler.post(() -> {
        long generation = bannerCounter(call.getData().opt("generation"));
        if (generation < 0) { call.reject("Invalid banner generation"); return; }
        if (generation >= bannerGeneration) { bannerGeneration = generation; hide(); }
        call.resolve();
    }); }
    private void destroyBanner() { if (banner!=null) { banner.setBannerAdEventListener(null);if (banner.getParent() instanceof FrameLayout) ((FrameLayout)banner.getParent()).removeView(banner);banner.destroy();banner=null; } bannerRequestedHeight=0;bannerLoaded=false;bannerRetryAt=0; }
    @Override protected void handleOnPause() {
        background = true; suspendBanner("background"); invalidateReservation("background"); markPresentationAway(session);
        if (session != null && !session.invoked) finish(session, "cancelled");
    }
    @Override protected void handleOnResume() {
        background = false;
        restoreBanner(); preloadAds();
        Session active = session;
        if (active != null) {
            checkPresentation(active);
            handler.postDelayed(() -> checkPresentation(active), FOREGROUND_SETTLE_MS);
        }
    }
    @PluginMethod public void dispose(PluginCall call) { handler.post(() -> { handleOnDestroy(); call.resolve(); }); }
    @Override protected void handleOnDestroy() {
        destroyed = true; invalidateReservation("disposed"); hide(); destroyBanner(); preloadGeneration++; rewardedGeneration++; handler.removeCallbacksAndMessages(null);
        getActivity().getWindow().getDecorView().getViewTreeObserver().removeOnWindowFocusChangeListener(focusListener);
        if (session != null) finish(session, "cancelled");
        if (interLoader != null) interLoader.cancelLoading();
        if (rewardLoader != null) rewardLoader.cancelLoading();
        if (interstitial != null) interstitial.setAdEventListener(null);
        if (rewarded != null) rewarded.setAdEventListener(null);
        interstitial = null; rewarded = null; interLoader = null; rewardLoader = null;
    }
}
