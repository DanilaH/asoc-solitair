import { Capacitor, registerPlugin } from '@capacitor/core';
import type { GameplayActivityCoordinator } from '@danilah/mini-games-kit/platform';
import type { SaveStore } from './storage';
import { eligibleReview, reviewExperience } from '../domain/engagement';
import { singleFlight, withinDeadline } from './optional-call';

type ReviewResult = { status: string; token?: string; active?: boolean; launched?: boolean; foreground?: boolean };
interface EngagementBridge {
  prepareReview(): Promise<ReviewResult>;
  launchReview(options: { token: string }): Promise<ReviewResult>;
  reviewState(options: { token?: string }): Promise<ReviewResult>;
  notificationPermission(): Promise<{ granted: boolean; foreground?: boolean; active?: boolean }>;
  requestNotificationPermission(): Promise<{ granted: boolean }>;
  takeDailyEntry(): Promise<{ entry: boolean }>;
}

export function createEngagement(store: SaveStore, activity: GameplayActivityCoordinator, report: (reason: string) => void,
    bridge?: EngagementBridge) {
  const native = bridge ?? (Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('SolitaireEngagement')
    ? registerPlugin<EngagementBridge>('SolitaireEngagement') : undefined);
  const prepare = singleFlight(() => native!.prepareReview());
  const permission = singleFlight(() => native!.notificationPermission());
  const requestPermission = singleFlight(() => native!.requestNotificationPermission());
  const takeEntry = singleFlight(() => native!.takeDailyEntry());
  let requestingPermission = false, permissionTimer: ReturnType<typeof setTimeout> | undefined;
  let active = true, checking = false, pendingEntry = false, reviewToken: string | undefined, retryTimer: ReturnType<typeof setTimeout> | undefined;
  const readReview = singleFlight(() => native!.reviewState({ token: reviewToken }));
  async function settleReview(token: string, result: ReviewResult) {
    if (!active) return;
    const settled = await store.mutate(save => {
      const state = save.reviewExperience;
      if (state?.reservation?.token !== token) return false;
      if (result.launched) { state.attempts++; state.lastAttempt = state.reservation.at; }
      else state.lastPrepareFailure = Date.now();
      delete state.reservation;
      return true;
    });
    if (reviewToken === token) reviewToken = undefined;
    if (settled) report(result.status);
  }
  function pollReview(token: string) {
    clearTimeout(retryTimer);
    retryTimer = setTimeout(async () => {
      if (!active || reviewToken !== token) return;
      try {
        const state = await withinDeadline(readReview(), 1200);
        if (state?.foreground && !state.active && state.status !== 'ready') {
          activity.setBlocked('review', false);
          await settleReview(token, state);
          return;
        }
      } catch { /* Retry on the same native port without a parallel RPC. */ }
      pollReview(token);
    }, 1200);
  }
  return {
    available: Boolean(native),
    async syncNotificationPermission() {
      return native ? (await withinDeadline(permission(), 1200).catch(() => undefined))?.granted : false;
    },
    async askNotificationPermission() {
      if (!native || requestingPermission) return false;
      requestingPermission = true;
      activity.setBlocked('notification-permission', true);
      const work = requestPermission();
      const actual = work.then(result => result.granted).catch(() => false).finally(() => {
        requestingPermission = false;
        clearTimeout(permissionTimer);
        if (active) activity.setBlocked('notification-permission', false);
      });
      const observed = new Promise<boolean>(resolve => {
        const poll = async () => {
          if (!active || !requestingPermission) return;
          const state = await withinDeadline(permission(), 1200).catch(() => undefined);
          if (state?.foreground && state.active === false) {
            activity.setBlocked('notification-permission', false);
            resolve(state.granted);
          } else permissionTimer = setTimeout(() => { void poll(); }, 1200);
        };
        permissionTimer = setTimeout(() => { void poll(); }, 2000);
      });
      return Promise.race([actual, observed]);
    },
    async takeDailyEntry(canOpen: () => boolean) {
      if (!native || !active || !canOpen()) return false;
      if (!pendingEntry) pendingEntry = (await withinDeadline(takeEntry().then(result => {
        if (result.entry) pendingEntry = true;
        return result;
      }), 1200).catch(() => undefined))?.entry ?? pendingEntry;
      if (!canOpen() || !pendingEntry) return false;
      pendingEntry = false;
      return true;
    },
    async recoverReview() {
      if (!native || !active || reviewToken) return;
      reviewToken = store.state.reviewExperience?.reservation?.token;
      if (reviewToken) pollReview(reviewToken);
    },
    async afterWin(canLaunch: () => boolean) {
      if (!native || !active || checking || reviewToken || !canLaunch() || !eligibleReview(store.state.reviewExperience, Date.now())) return;
      checking = true;
      try {
        const prepared = await withinDeadline(prepare(), 11_000);
        if (!active) return;
        if (!prepared || prepared.status !== 'ready' || !prepared.token) {
          report(prepared?.status ?? 'prepare_pending');
          await store.mutate(save => { (save.reviewExperience ??= reviewExperience()).lastPrepareFailure = Date.now(); });
          return;
        }
        if (!canLaunch()) return;
        const token = prepared.token;
        await store.mutate(save => {
          if (eligibleReview(save.reviewExperience, Date.now())) save.reviewExperience!.reservation = { token, at: Date.now() };
        });
        if (!active || store.state.reviewExperience?.reservation?.token !== token) return;
        if (!canLaunch()) { await settleReview(token, { status: 'context_changed' }); return; }
        reviewToken = token;
        activity.setBlocked('review', true);
        pollReview(token);
        void native.launchReview({ token }).then(async result => {
          if (!active || reviewToken !== token) return;
          if (!result.foreground) return;
          activity.setBlocked('review', false);
          await settleReview(token, result);
          clearTimeout(retryTimer);
        }).catch(() => undefined);
      } catch { report('review_error'); }
      finally { checking = false; }
    },
    destroy() { active = false; clearTimeout(retryTimer); clearTimeout(permissionTimer); },
  };
}
