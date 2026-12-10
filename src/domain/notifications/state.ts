import { LIVES_RULES } from '../campaign-lives';
import { releaseProfile } from '../../config/profile';
import { localDay } from '../meta';
import type { Save } from '../types';

export const notificationExperience = Boolean(releaseProfile && import.meta.env?.VITE_ASOC_ARCHIVE_267 !== '1' &&
  !import.meta.env?.VITE_ASOC_CAMPAIGN_PLAYTEST && !import.meta.env?.VITE_ASOC_ARCHIVE_227 &&
  !import.meta.env?.VITE_ASOC_ARCHIVE_229 && !import.meta.env?.VITE_ASOC_ARCHIVE_230);
export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;
export const notificationCategories = ['daily', 'rewards', 'timed', 'return'] as const;
export type Category = typeof notificationCategories[number];
export type GiftTier = 7 | 14 | 30;
export type ClockSample = { boot: number; elapsed: number };
type Permission = 'unknown' | 'granted' | 'denied' | 'system-blocked' | 'unavailable';
type Gift = { episode: number; tier: GiftTier };
export interface NotificationState {
  version: 1;
  enabled: boolean;
  categories: Record<Category, boolean>;
  explicitDaily: boolean;
  sound: boolean;
  guide: { shown: number; lastAt: number; answer: 'pending' | 'later' | 'disabled' | 'enabled'; qualifiedAt: number };
  permission: Permission;
  lastPlay: number;
  playClock?: ClockSample;
  playDays: { date: string; bin: number }[];
  gift?: Gift;
  pendingGift?: { gift: Gift; clock: ClockSample };
  lastGiftClaimAt: number;
  workshopSeen: number;
  nativeCursor?: number;
  treasureSeen?: number;
  lifeCycle?: { fullAt: number };
}

export const giftRewards = {
  7: { coins: 100, hints: 0, undos: 1, label: '100 монет и отмена' },
  14: { coins: 150, hints: 1, undos: 0, label: '150 монет и подсказка' },
  30: { coins: 200, hints: 1, undos: 1, label: '200 монет, подсказка и отмена' },
} as const;

export function notificationState(save: Save): NotificationState {
  const daily = save.dailyReminder?.enabled === true, timed = save.events?.treasure?.reminders === true;
  return save.notifications ??= {
    version: 1, enabled: daily || timed, categories: { daily, timed, rewards: false, return: false },
    explicitDaily: daily, sound: true, permission: 'unknown',
    guide: { shown: 0, lastAt: 0, answer: daily || timed ? 'enabled' :
      save.dailyReminder?.entryAnswered ? 'disabled' : 'pending', qualifiedAt: 0 },
    lastPlay: 0, playDays: [], lastGiftClaimAt: 0, workshopSeen: 0,
  };
}

const natural = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;
export function validNotifications(state: NotificationState) {
  return Boolean(state?.version === 1 && [state.enabled, state.explicitDaily, state.sound,
    ...notificationCategories.map(category => state.categories?.[category])].every(value => typeof value === 'boolean') &&
    ['unknown', 'granted', 'denied', 'system-blocked', 'unavailable'].includes(state.permission) &&
    state.guide && ['pending', 'later', 'disabled', 'enabled'].includes(state.guide.answer) &&
    [state.guide.shown, state.guide.lastAt, state.guide.qualifiedAt, state.lastPlay, state.lastGiftClaimAt, state.workshopSeen].every(natural) &&
    state.guide.shown <= 2 && [state.nativeCursor, state.treasureSeen].every(value => value === undefined || natural(value)) &&
    (state.lifeCycle === undefined || natural(state.lifeCycle?.fullAt) && state.lifeCycle.fullAt > 0) &&
    Array.isArray(state.playDays) && state.playDays.length <= 14 &&
    state.playDays.every(row => row && /^\d{4}-\d\d-\d\d$/.test(row.date) && natural(row.bin) && row.bin < 48) &&
    new Set(state.playDays.map(row => row.date)).size === state.playDays.length &&
    (!state.playClock || natural(state.playClock.boot) && natural(state.playClock.elapsed)) &&
    (state.gift === undefined || validGift(state.gift)) &&
    (state.pendingGift === undefined || validGift(state.pendingGift?.gift) &&
      state.pendingGift.gift.episode < state.lastPlay &&
      natural(state.pendingGift.clock?.boot) && natural(state.pendingGift.clock?.elapsed)));
}

function validGift(gift: Gift | undefined) {
  return gift && natural(gift.episode) && gift.episode > 0 && [7, 14, 30].includes(gift.tier);
}

export function qualifyNotificationGuide(save: Save, now: number) {
  const guide = notificationState(save).guide;
  if (natural(now) && now > guide.qualifiedAt) guide.qualifiedAt = now;
}

export function mayShowNotificationGuide(state: NotificationState, now: number) {
  const { guide, permission } = state;
  return !state.enabled && (permission === 'unknown' || permission === 'granted') &&
    (guide.answer === 'pending' && guide.shown === 0 && guide.qualifiedAt > 0 ||
     guide.answer === 'later' && guide.shown === 1 && guide.qualifiedAt > guide.lastAt && now - guide.lastAt >= 7 * DAY);
}

export function observeReturnGift(save: Save, now: number, clock?: ClockSample): Gift | undefined {
  const state = notificationState(save);
  if (state.gift) return state.gift;
  const pending = state.pendingGift;
  if (pending) {
    if (!clock || now < state.lastPlay) return;
    delete state.pendingGift;
    if (!save.profile.rewards.includes(giftReceipt(pending.gift.episode)) &&
        clockAgrees(pending.gift.episode, pending.clock, now, clock)) return state.gift = pending.gift;
  }
  const tier = returnGiftTierAt(save, state, now);
  if (!tier || state.playClock && (!clock || !clockAgrees(state.lastPlay, state.playClock, now, clock))) return;
  return state.gift = { episode: state.lastPlay, tier };
}

function clockAgrees(episode: number, previous: ClockSample, now: number, current: ClockSample) {
  return previous.boot !== current.boot || current.elapsed >= previous.elapsed &&
    Math.abs(now - episode - (current.elapsed - previous.elapsed)) <= 5 * 60_000;
}

export function returnGiftTierAt(save: Save, state: NotificationState, now: number): GiftTier | undefined {
  if (!natural(now) || !state.lastPlay || state.gift || state.pendingGift || now - state.lastPlay < 7 * DAY ||
      state.lastGiftClaimAt > 0 && now - state.lastGiftClaimAt < 30 * DAY ||
      save.profile.rewards.includes(giftReceipt(state.lastPlay))) return;
  const absence = now - state.lastPlay;
  return absence >= 30 * DAY ? 30 : absence >= 14 * DAY ? 14 : 7;
}

export function recordMeaningfulPlay(save: Save, now: number, clock?: ClockSample, freshClock = true) {
  const state = notificationState(save);
  if (!natural(now) || now <= state.lastPlay) return;
  // Resolve the previous episode in the same durable write as the accepted move.
  // If a native sample is pending, freeze the tier at the first return.
  const returnClock = freshClock ? clock : undefined;
  observeReturnGift(save, now, returnClock);
  if (state.playClock && !returnClock && !state.pendingGift) {
    const tier = returnGiftTierAt(save, state, now);
    if (tier) state.pendingGift = { gift: { episode: state.lastPlay, tier }, clock: state.playClock };
  }
  if (!state.lastPlay || now - state.lastPlay >= 30 * 60_000) {
    const date = new Date(now), day = localDay(date);
    if (!state.playDays.some(row => row.date === day)) {
      state.playDays.push({ date: day, bin: date.getHours() * 2 + (date.getMinutes() >= 30 ? 1 : 0) });
      state.playDays = state.playDays.slice(-14);
    }
  }
  state.lastPlay = now;
  state.playClock = clock;
}

export const giftReceipt = (episode: number) => `return-gift:1:${episode}`;
export function claimReturnGift(save: Save, episode: number, now: number) {
  const state = notificationState(save), gift = state.gift;
  if (!gift || gift.episode !== episode || !natural(now) || now < episode || now < state.lastGiftClaimAt ||
      save.profile.rewards.includes(giftReceipt(episode))) return;
  const reward = giftRewards[gift.tier], profile = save.profile;
  if (![profile.coins + reward.coins, profile.hints + reward.hints, profile.undos + reward.undos].every(natural)) return;
  profile.rewards.push(giftReceipt(episode));
  profile.coins += reward.coins; profile.hints += reward.hints; profile.undos += reward.undos;
  state.lastGiftClaimAt = now;
  delete state.gift;
  return reward;
}


/** The existing timer is the authority. A paid or earned life cancels an
 * outstanding notification plan instead of masquerading as a timer refill. */
export function trackLifeNotification(before: Save, save: Save, now: number, source?: string) {
  const current = save.campaignLives, previous = before.campaignLives;
  if (!current || current.remaining === previous?.remaining && current.refillAt === previous?.refillAt) return;
  const existing = save.notifications?.lifeCycle;
  if (current.remaining === 0 && current.refillAt !== undefined) {
    notificationState(save).lifeCycle = { fullAt: current.refillAt + (LIVES_RULES.max - 1) * LIVES_RULES.refillMs };
  } else if (existing && (source !== 'life_timer' ||
    current.remaining === LIVES_RULES.max && now < existing.fullAt)) {
    delete save.notifications!.lifeCycle;
  }
}
