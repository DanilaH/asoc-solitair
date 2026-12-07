import type { NotificationRoute } from '../domain/notifications/providers';
import { Capacitor, registerPlugin } from '@capacitor/core';
import type { GameplayActivityCoordinator } from '@danilah/mini-games-kit/platform';
import type { SaveStore } from './storage';
import { eligibleReview, reviewExperience } from '../domain/engagement';
import { singleFlight, withinDeadline } from './optional-call';

type ObserveEngagement = (feature: 'reminder' | 'review', action: string, result?: string) => void;
type NotificationResult = { granted: boolean; foreground?: boolean; active?: boolean; known?: boolean; schedule?: string };
type ReviewResult = { status: string; token?: string; active?: boolean; launched?: boolean; foreground?: boolean };
export interface NotificationEntry {
  key: string; reason: string; route: NotificationRoute; target: string; at: number; expires: number;
  provider: string; template: string; creative: string; tone: string; version: number;
}
export interface NotificationObservation {
  sequence: number; action: 'schedule' | 'cancel' | 'attempt' | 'posted' | 'failed';
  provider?: string; reason?: string; template?: string; creative?: string; tone?: string; version?: number;
}
interface EngagementBridge {
  notificationEvents?(args: { after: number }): Promise<{ rows: NotificationObservation[] }>;
  takeNotificationEntry?(): Promise<{ entry?: NotificationEntry }>;
  openNotificationSettings?(): Promise<void>;
  addListener?(event: 'reminderSchedule', listener: (result: { schedule: string }) => void):
    Promise<{ remove(): Promise<void> }>;
  prepareReview(): Promise<ReviewResult>;
  launchReview(options: { token: string }): Promise<ReviewResult>;
  reviewState(options: { token?: string }): Promise<ReviewResult>;
  notificationPermission(): Promise<NotificationResult>;
  requestNotificationPermission(): Promise<NotificationResult>;
  takeDailyEntry(): Promise<{ entry: boolean }>;
  takeTreasureEntry?(): Promise<{ entry: boolean }>;
}

export function createEngagement(store: SaveStore, activity: GameplayActivityCoordinator, report: (reason: string) => void,
    bridge?: EngagementBridge, observe?: ObserveEngagement) {
  const native = bridge ?? (Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('SolitaireEngagement')
    ? registerPlugin<EngagementBridge>('SolitaireEngagement') : undefined);
  const prepare = singleFlight(() => native!.prepareReview());
  const permission = singleFlight(() => native!.notificationPermission());
  const requestPermission = singleFlight(() => native!.requestNotificationPermission());
  const takeEntry = singleFlight(() => native!.takeDailyEntry());
  const takeTreasure = singleFlight(() => native!.takeTreasureEntry!());
  let requestingPermission = false, permissionTimer: ReturnType<typeof setTimeout> | undefined;
  let active = true, checking = false, pendingEntry = false, reviewToken: string | undefined, retryTimer: ReturnType<typeof setTimeout> | undefined;
  let pendingTreasure = false;
  let pendingNotification: NotificationEntry | undefined;
  const takeNotification = singleFlight(async () => {
    const result = await native!.takeNotificationEntry!();
    if (result.entry?.key) pendingNotification = result.entry;
  });
  const readReview = singleFlight(() => native!.reviewState({ token: reviewToken }));
  let observedPermission: string | undefined, observedSchedule: string | undefined;
  function observeNotification(result: NotificationResult | undefined) {
    const permission = !result || result.known === false ? 'unknown' : result.granted ? 'granted' : 'denied';
    if (observedPermission !== permission) {
      observedPermission = permission;
      observe?.('reminder', 'permission', permission);
    }
    if (result?.schedule && observedSchedule !== result.schedule) {
      observedSchedule = result.schedule;
      observe?.('reminder', 'schedule', result.schedule);
    }
  }
  let scheduleListener: { remove(): Promise<void> } | undefined;
  void native?.addListener?.('reminderSchedule', ({ schedule }) => {
    if (!active || schedule === 'already_scheduled' && observedSchedule === 'scheduled' || schedule === observedSchedule) return;
    observedSchedule = schedule;
    observe?.('reminder', 'schedule', schedule);
  }).then(handle => { if (active) scheduleListener = handle; else void handle.remove().catch(() => undefined); })
    .catch(() => undefined);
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
    if (settled) {
      report(result.status);
      observe?.('review', result.launched ? 'launch_result' : 'failed', result.status);
      if (result.launched && result.foreground) observe?.('review', 'foreground_return', result.status);
    }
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
      if (!native) return false;
      const state = await withinDeadline(permission(), 1200).catch(() => undefined);
      observeNotification(state);
      return state?.granted;
    },
    async askNotificationPermission() {
      if (!native || requestingPermission) return false;
      requestingPermission = true;
      activity.setBlocked('notification-permission', true);
      const work = requestPermission();
      const actual = work.then(result => { observeNotification(result); return result.granted; })
        .catch(() => { observeNotification(undefined); return false; }).finally(() => {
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
            observeNotification(state);
            resolve(state.granted);
          } else permissionTimer = setTimeout(() => { void poll(); }, 1200);
        };
        permissionTimer = setTimeout(() => { void poll(); }, 2000);
      });
      return Promise.race([actual, observed]);
    },
    async takeNotificationEntry(canOpen: () => boolean) {
      if (!native?.takeNotificationEntry || !active || !canOpen()) return;
      if (!pendingNotification) await withinDeadline(takeNotification(), 1200).catch(() => undefined);
      if (!canOpen() || !pendingNotification) return;
      const entry = pendingNotification;
      pendingNotification = undefined;
      return entry;
    },
    async notificationEvents(after: number) {
      if (!native?.notificationEvents || !active) return [];
      return (await withinDeadline(native.notificationEvents({ after }), 1200).catch(() => undefined))?.rows ?? [];
    },
    async openNotificationSettings() {
      await native?.openNotificationSettings?.();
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
    async takeTreasureEntry(canOpen: () => boolean) {
      if (!native?.takeTreasureEntry || !active || !canOpen()) return false;
      if (!pendingTreasure) await withinDeadline(takeTreasure().then(result => {
        if (result.entry) pendingTreasure = true;
      }), 1200).catch(() => undefined);
      if (!canOpen() || !pendingTreasure) return false;
      pendingTreasure = false;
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
      observe?.('review', 'eligible');
      observe?.('review', 'requested');
      try {
        const prepared = await withinDeadline(prepare(), 11_000);
        if (!active) return;
        if (!prepared || prepared.status !== 'ready' || !prepared.token) {
          report(prepared?.status ?? 'prepare_pending');
          observe?.('review', prepared?.status.startsWith('unsupported') ? 'unsupported' : 'failed', prepared?.status ?? 'prepare_pending');
          await store.mutate(save => { (save.reviewExperience ??= reviewExperience()).lastPrepareFailure = Date.now(); });
          return;
        }
        observe?.('review', 'prepared');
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
        observe?.('review', 'launch_requested');
        void native.launchReview({ token }).then(async result => {
          if (!active || reviewToken !== token) return;
          if (!result.foreground) return;
          activity.setBlocked('review', false);
          await settleReview(token, result);
          clearTimeout(retryTimer);
        }).catch(() => undefined);
      } catch { report('review_error'); observe?.('review', 'failed', 'review_error'); }
      finally { checking = false; }
    },
    destroy() { active = false; clearTimeout(retryTimer); clearTimeout(permissionTimer); void scheduleListener?.remove().catch(() => undefined); },
  };
}
