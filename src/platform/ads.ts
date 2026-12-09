import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { DurableReceiptQueue, type ReceiptCommitResult, type GameplayActivityCoordinator } from '@danilah/mini-games-kit/platform';
import type { NativeBannerPlacement, NativeBannerPlacementInput } from '@danilah/mini-games-kit/layout';
import { singleFlight, withinDeadline } from './optional-call';
import { parseFullscreenShown, parseReceipt, type EarnedReceipt, type FullscreenShown, type AdPlacement } from '../domain/services';

export interface AdRequest { kind: 'rewarded' | 'interstitial'; placement: AdPlacement; attempt: string; dealId: string; mode: 'campaign' | 'daily'; opportunity?: string; reservationToken?: string; reservationGeneration?: number }
export type InterstitialReservationResult = { ready: false; reason: string } |
  { ready: true; token: string; generation: number; expiresInMs: number };
export interface AdOutcome { shown: boolean; reason?: string; terminalNoReward?: true; pendingTerminal?: true; outcome: 'dismissed' | 'unavailable' | 'error' | 'cancelled' }
export interface AdStatus { rewarded: boolean; interstitial: boolean; banner: boolean; mode: string; build?: string; ready?: boolean; interstitialLoaded?: boolean; rewardedLoaded?: boolean; rewardedLoading?: boolean; interstitialLoading?: boolean; campaignApproved?: boolean; livesApproved?: boolean; offersApproved?: boolean }
export interface AdEvent { kind: 'rewarded' | 'interstitial' | 'banner'; phase: string; placement?: string; reason?: string; reservationToken?: string; opportunity?: string; elapsedMs?: number }
interface PendingLife { id: string; dealId: string }
export interface AdsBridge {
  status(): Promise<AdStatus>;
  prepareInterstitial(): Promise<void>;
  discardInterstitial?(): Promise<void>;
  reserveInterstitial?(request: AdRequest): Promise<InterstitialReservationResult>;
  releaseInterstitialReservation?(options: { token: string }): Promise<void>;
  show(request: AdRequest): Promise<AdOutcome>;
  fullscreenState?(): Promise<{ foreground: boolean; session: 'idle' | 'active' | 'awaiting-terminal'; shown: boolean }>;
  pending(): Promise<{ receipts: unknown[]; activeLife?: PendingLife | null }>;
  acknowledge(options: { id: string }): Promise<void>;
  rewardOfferIdle?(): Promise<{ idle: boolean }>;
  pendingShown(): Promise<{ shown: unknown | null }>;
  acknowledgeShown(options: { id: string }): Promise<void>;
  cancelPending(): Promise<void>;
  measureBanner(options: { viewportWidth: number; slotX: number; slotWidth: number }): Promise<Omit<NativeBannerPlacementInput, 'slot' | 'viewport'> | null>;
  placeBanner(options: { placement: NativeBannerPlacement; generation: number }): Promise<void | { applied: boolean; reason?: string }>;
  bannerDiagnostics?(): Promise<unknown>;
  hideBanner(options: { generation: number }): Promise<void>;
  dispose(): Promise<void>;
  addListener(name: 'adEvent', callback: (event: AdEvent) => void): Promise<PluginListenerHandle>;
}
export const disabledStatus: AdStatus = { rewarded: false, interstitial: false, banner: false, mode: 'disabled' };
const unavailable: AdOutcome = { shown: false, outcome: 'unavailable', terminalNoReward: true };
const SHOWN_CHECK_MS = 1500;
const TERMINAL_CHECK_MS = 1600;

const withinShownCheck = <T>(work: Promise<T>) => withinDeadline(work, SHOWN_CHECK_MS);
/** No web mocks; injected bridges exist solely as ordinary unit-test constructor dependencies. */
export function createAds(options: {
  activity: Pick<GameplayActivityCoordinator, 'setBlocked' | 'isBlocked'>;
  commit(receipt: EarnedReceipt): Promise<ReceiptCommitResult>;
  commitShown(shown: FullscreenShown): Promise<ReceiptCommitResult>;
  beforeShow(request: AdRequest): Promise<void>;
  pendingLife?(): PendingLife | undefined;
  retireLife?(request: PendingLife): Promise<void>;
  pendingOffer?(): string | undefined;
  retireOffer?(id: string): Promise<void>;
  onStatus(status: AdStatus): void;
  onEvent(event: AdEvent): void;
}, bridge?: AdsBridge) {
  const native = bridge ?? (Capacitor.isNativePlatform() ? registerPlugin<AdsBridge>('SolitaireAds') : undefined);
  let alive = true, showing = false, nativeNeedsTerminal = false, showBridgePending = false;
  const readShown = singleFlight(() => native!.pendingShown());
  const readFullscreen = singleFlight(() => native!.fullscreenState!());
  const readOfferIdle = singleFlight(() => native!.rewardOfferIdle!());
  const readStatus = singleFlight(() => native!.status());
  let retryDelay = 1000, shownChanged = false;
  let interstitialEpoch = 0, readinessRevision = 0, rewardedRevision = 0;
  let status = disabledStatus;
  let listener: PluginListenerHandle | undefined;
  let recoveryFlight: Promise<void> | undefined, shownFlight: Promise<boolean> | undefined, prepareFlight: Promise<void> | undefined, statusFlight: Promise<void> | undefined;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let reservationRevision = 0;
  let reservationFlight: Promise<InterstitialReservationResult> | undefined;
  let nativeReservationPending = false;
  let reservation: { token: string; generation: number; expiresAt: number; request: AdRequest;
    invalidated: Promise<void>; invalidate(): void; expiry: ReturnType<typeof setTimeout> } | undefined;
  const sameRequest = (a: AdRequest, b: AdRequest) => a.kind === b.kind && a.placement === b.placement &&
    a.attempt === b.attempt && a.dealId === b.dealId && a.mode === b.mode;
  function cancelReservation() {
    reservationRevision++;
    const old = reservation; reservation = undefined;
    if (old) {
      clearTimeout(old.expiry); old.invalidate();
      void native?.releaseInterstitialReservation?.({ token: old.token }).catch(() => undefined);
    }
  }
  function reservationReady(request: AdRequest) {
    return Boolean(alive && reservation && performance.now() < reservation.expiresAt &&
      sameRequest(reservation.request, request) && request.reservationToken === reservation.token &&
      request.reservationGeneration === reservation.generation);
  }
  const queue = new DurableReceiptQueue<EarnedReceipt>({ commit: async r => {
    if (!alive) throw Error('Disposed receipt receiver');
    return options.commit(r);
  }, acknowledge: async id => { if (!alive) throw Error('Disposed receipt receiver'); await native?.acknowledge({ id }); } });
  const shownQueue = new DurableReceiptQueue<FullscreenShown>({ commit: async shown => {
    if (!alive) throw Error('Disposed display receiver');
    return options.commitShown(shown);
  }, acknowledge: async id => { if (!alive) throw Error('Disposed display receiver'); await native?.acknowledgeShown({ id }); } });
  function schedule() {
    if (!alive || !native || retry !== undefined) return;
    retry = setTimeout(() => { retry = undefined; void refresh(); void recover(); retryDelay = Math.min(30_000, retryDelay * 2); schedule(); }, status.ready ? 30_000 : retryDelay);
  }
  function recoverEarned(): Promise<void> {
    if (!alive || !native) return Promise.resolve();
    if (recoveryFlight) return withinShownCheck(recoveryFlight).then(() => undefined);
    recoveryFlight = (async () => {
      try {
        const life = options.pendingLife?.();
        const result = await native.pending();
        if (!alive) return;
        const receipts = result.receipts.map(parseReceipt);
        for (const receipt of receipts) { if (!alive) return; await queue.deliver(receipt); }
        // Only a successful native snapshot can establish that the authorization
        // cannot earn a reward. Older bridges omit activeLife, so keep their request.
        if (alive && life && result.activeLife === null && !receipts.some(receipt =>
            receipt.placement === 'life-refill' && receipt.attempt === life.id && receipt.dealId === life.dealId)) {
          // Shown cadence may still need this nonce after a process restart.
          // Read again after any earlier lookup, which may have predated the show.
          await shownFlight;
          if (await recoverShown() && alive) await options.retireLife?.(life);
        }
      } catch { /* Retry in the background, retaining the exact native receipt. */ }
      finally { recoveryFlight = undefined; }
    })();
    return withinShownCheck(recoveryFlight).then(() => undefined);
  }
  function recoverShown(): Promise<boolean> {
    if (!alive || !native) return Promise.resolve(false);
    if (shownFlight) return shownFlight;
    shownFlight = (async () => {
      do {
        shownChanged = false;
        const record = await withinShownCheck(readShown());
        if (!alive || !record) return false;
        if (record.shown !== null) await shownQueue.deliver(parseFullscreenShown(record.shown));
      } while (alive && shownChanged);
      return alive;
    })().catch(() => false).finally(() => { shownFlight = undefined; });
    return shownFlight;
  }
  async function recover(): Promise<void> {
    await withinShownCheck(Promise.all([recoverEarned(), recoverShown()]));
  }
  async function nativeCanShow() {
    if (!nativeNeedsTerminal) return true;
    if (!native?.fullscreenState) return false;
    const state = await withinShownCheck(readFullscreen()).catch(() => undefined);
    if (state?.foreground && state.session === 'idle') nativeNeedsTerminal = false;
    return !nativeNeedsTerminal;
  }
  async function showUntilForeground(request: AdRequest): Promise<AdOutcome> {
    showBridgePending = true;
    const result = Promise.resolve().then(() => native!.show(request)).finally(() => { showBridgePending = false; });
    if (!native?.fullscreenState) return result;
    let done = false, timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([result, new Promise<AdOutcome>(resolve => {
        const check = async () => {
          if (done) return;
          if (!alive) { resolve({ shown: false, outcome: 'cancelled' }); return; }
          const state = await withinShownCheck(readFullscreen()).catch(() => undefined);
          if (done) return;
          if (state?.foreground && (state.session === 'idle' || state.session === 'awaiting-terminal')) {
            // An observation of the activity cannot serve as a reward or a
            // terminal no-reward answer for a persisted offer.
            resolve({ shown: state.shown === true, outcome: 'error', ...(state.session !== 'idle' && { pendingTerminal: true }) });
          } else timer = setTimeout(() => { void check(); }, TERMINAL_CHECK_MS);
        };
        timer = setTimeout(() => { void check(); }, TERMINAL_CHECK_MS);
      })]);
    } finally { done = true; clearTimeout(timer); }
  }
  async function reconcileOffer(): Promise<boolean> {
    const offer = options.pendingOffer?.();
    if (!offer) return true;
    if (!alive || !native?.rewardOfferIdle || showing) return false;
    // Both journals are consulted on the same native handler. An unavailable
    // snapshot cannot establish that a persisted authorization is terminal.
    try {
      await withinShownCheck(recover());
      const status = await withinShownCheck(readOfferIdle());
      if (alive && !showing && status?.idle && options.pendingOffer?.() === offer) await options.retireOffer?.(offer);
    } catch { /* Preserve the quote for the next foreground/recovery attempt. */ }
    return options.pendingOffer?.() === undefined;
  }
  function refresh(): Promise<void> {
    if (!alive || !native) return Promise.resolve();
    if (statusFlight) return withinShownCheck(statusFlight).then(() => undefined);
    const revision = readinessRevision, rewardRevision = rewardedRevision;
    statusFlight = readStatus().then(value => {
      if (!alive) return;
      if (revision === readinessRevision && value.interstitialLoaded && !status.interstitialLoaded) interstitialEpoch++;
      status = { ...value,
        interstitialLoaded: revision === readinessRevision ? value.interstitialLoaded : status.interstitialLoaded,
        rewardedLoaded: rewardRevision === rewardedRevision ? value.rewardedLoaded : status.rewardedLoaded,
        rewardedLoading: rewardRevision === rewardedRevision ? value.rewardedLoading : status.rewardedLoading,
      };
      options.onStatus({ ...status });
    }).catch(() => undefined).finally(() => { statusFlight = undefined; });
    return withinShownCheck(statusFlight).then(() => undefined);
  }
  if (native) {
    void native.addListener('adEvent', event => {
      if (!alive) return;
      if (event.kind === 'interstitial' && ['loaded', 'load_error', 'show', 'show_error', 'dismiss', 'discarded', 'reserved', 'reservation_invalidated'].includes(event.phase)) {
        readinessRevision++;
        if (event.phase === 'loaded') interstitialEpoch++;
        status = { ...status, interstitialLoaded: event.phase === 'loaded' };
      }
      if (event.kind === 'rewarded' && ['request', 'loaded', 'load_error', 'presenting', 'show_error'].includes(event.phase)) {
        rewardedRevision++;
        status = { ...status, rewardedLoaded: event.phase === 'loaded', rewardedLoading: event.phase === 'request' };
        options.onStatus({ ...status });
      }
      if (event.phase === 'reservation_invalidated' && event.reservationToken === reservation?.token) cancelReservation();
      if (event.phase === 'initialized') void refresh();
      options.onEvent(event);
      if (['earned', 'receipt_pending', 'dismiss'].includes(event.phase)) void recoverEarned();
      if (event.phase === 'show') { shownChanged = true; void recoverShown(); }
    }).then(handle => { if (!alive) void handle.remove().catch(() => undefined); else { listener = handle; void refresh(); } }).catch(() => undefined);
    void refresh(); void recover(); schedule();
  }
  return {
    get status() { return status; },
    get bridge() { return native; },
    get showing() { return showing; },
    get interstitialEpoch() { return interstitialEpoch; },
    reservationReady,
    cancelReservation,
    reserveInterstitial(request: AdRequest): Promise<InterstitialReservationResult> {
      if (!alive || !native?.reserveInterstitial || !status.interstitial || showing || reservation || reservationFlight || nativeReservationPending || options.activity.isBlocked())
        return Promise.resolve({ ready: false, reason: 'unavailable' });
      const revision = ++reservationRevision, started = performance.now();
      reservationFlight = (async (): Promise<InterstitialReservationResult> => {
        if (!await nativeCanShow() || !await withinShownCheck(recoverShown()) || !alive || revision !== reservationRevision || options.activity.isBlocked())
          return { ready: false, reason: 'context' };
        nativeReservationPending = true;
        const pending = Promise.resolve().then(() => native.reserveInterstitial!({ ...request })).then(value => {
          if (value.ready && (!alive || revision !== reservationRevision)) {
            void native.releaseInterstitialReservation?.({ token: value.token }).catch(() => undefined);
            return { ready: false as const, reason: 'cancelled' };
          }
          return value;
        }).finally(() => { nativeReservationPending = false; });
        const value = await withinShownCheck(pending);
        if (!value) { if (revision === reservationRevision) reservationRevision++; return { ready: false, reason: 'timeout' }; }
        if (!value.ready) return value;
        const expiresAt = started + Math.min(5000, Math.max(0, value.expiresInMs));
        if (!value.token || !Number.isSafeInteger(value.generation) || expiresAt <= performance.now() || options.activity.isBlocked()) {
          void native.releaseInterstitialReservation?.({ token: value.token }).catch(() => undefined);
          return { ready: false, reason: 'expired' };
        }
        let invalidate!: () => void;
        const invalidated = new Promise<void>(resolve => { invalidate = resolve; });
        const expiry = setTimeout(() => {
          if (reservation?.token !== value.token) return;
          cancelReservation();
          if (alive) options.onEvent({ kind: 'interstitial', phase: 'reservation_invalidated', placement: request.placement,
            reservationToken: value.token, reason: 'local_expiry' });
        }, Math.max(1, expiresAt - performance.now()));
        reservation = { token: value.token, generation: value.generation, expiresAt, request: { ...request }, invalidated, invalidate, expiry };
        readinessRevision++; status = { ...status, interstitialLoaded: false };
        return value;
      })().catch(() => ({ ready: false as const, reason: 'error' })).finally(() => { reservationFlight = undefined; });
      return reservationFlight;
    },
    async discardInterstitial() {
      cancelReservation();
      readinessRevision++;
      status = { ...status, interstitialLoaded: false };
      if (native?.discardInterstitial) await withinShownCheck(native.discardInterstitial()).catch(() => undefined);
    },
    refresh, recover,
    async canAuthorizeOffer() {
      if (!alive || !native || !status.rewarded || status.rewardedLoaded === false || showing) return false;
      return await nativeCanShow() && !showBridgePending && Boolean(await withinShownCheck(recoverShown())) && await reconcileOffer();
    },
    prepareInterstitial(): Promise<void> {
      if (!alive || !native || showing || reservation || reservationFlight || !status.interstitial && !status.rewarded) return Promise.resolve();
      if (prepareFlight) return prepareFlight;
      prepareFlight = native.prepareInterstitial().catch(() => undefined).finally(() => { prepareFlight = undefined; });
      return prepareFlight;
    },
    async show(request: AdRequest): Promise<AdOutcome> {
      const opportunity = request.opportunity ?? crypto.randomUUID();
      request = { ...request, opportunity };
      const report = (phase: string, reason?: string) => options.onEvent({ kind: request.kind, phase, placement: request.placement, reason, opportunity });
      const decline = (reason: string): AdOutcome => { report('show_denied', reason); return { ...unavailable, reason }; };
      report('opportunity');
      if (!alive || !native || !status[request.kind]) return decline('sdk_unavailable');
      if (showing || showBridgePending) return decline('fullscreen_busy');
      if (options.activity.isBlocked()) return decline('activity');
      if ((request.reservationToken || reservation) && !reservationReady(request)) return decline('reservation_stale');
      if (request.kind === 'rewarded' && status.rewardedLoaded === false) {
        void native.prepareInterstitial().catch(() => undefined);
        return decline(status.rewardedLoading ? 'loading' : 'not_loaded');
      }
      report('show_request');
      showing = true;
      let ownsActivity = false, enteredNative = false;
      try {
        // Resolve any persisted display before re-evaluating product cooldown.
        // The game stays available throughout the journal preflight.
        if (!await nativeCanShow()) return decline('awaiting_terminal');
        if (!await withinShownCheck(recoverShown())) return decline('journal');
        if (!alive || options.activity.isBlocked()) return decline('activity');
        ownsActivity = true;
        options.activity.setBlocked('ad', true);
        const held = request.reservationToken ? reservation : undefined;
        const eligibility = options.beforeShow({ ...request });
        if (held) {
          // Native cancellation is definitive while we have not entered show.
          // A late read-only/durable eligibility completion cannot resurrect it.
          const authorized = await Promise.race([eligibility.then(() => true), held.invalidated.then(() => false)]);
          if (!authorized) return decline('reservation_stale');
        } else await eligibility;
        if (!alive) return decline('disposed');
        if (request.reservationToken) {
          if (!reservationReady(request)) return decline('reservation_stale');
          clearTimeout(reservation!.expiry); reservation = undefined; reservationRevision++;
        }
        enteredNative = true;
        const result = await showUntilForeground({ ...request });
        if (result.pendingTerminal) nativeNeedsTerminal = true;
        if (!result.shown) report(result.outcome, result.reason);
        if (result.shown) {
          // The earlier read may have started before the SDK callback.
          await withinShownCheck((async () => {
            await shownFlight;
            await recoverShown();
          })());
        }
        return result;
      } catch { report('show_error', enteredNative ? 'bridge_error' : 'preflight'); return { shown: false, outcome: 'error', ...(!enteredNative && { terminalNoReward: true as const }) }; }
      finally {
        if (!enteredNative && request.reservationToken) cancelReservation();
        showing = false;
        if (ownsActivity) options.activity.setBlocked('ad', false);
        if (alive) void recover();
      }
    },
    destroy() {
      if (!alive) return; alive = false;
      cancelReservation();
      clearTimeout(retry); void listener?.remove().catch(() => undefined);
      void native?.dispose().catch(() => undefined);
    },
  };
}
