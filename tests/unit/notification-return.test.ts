import { describe, expect, it } from 'vitest';
import { LIVES_PREVIEW, LIVES_RULES } from '../../src/domain/campaign-lives';
import { campaignId } from '../../src/domain/progression';
import { m1WeekRows, scheduleTasks, taskRewardState } from '../../src/domain/events/daily-tasks';
import type { Save } from '../../src/domain/types';
import { DAY, claimReturnGift, giftReceipt, mayShowNotificationGuide, notificationState,
  observeReturnGift, qualifyNotificationGuide, recordMeaningfulPlay, trackLifeNotification, validNotifications } from '../../src/domain/notifications/state';
import { notificationCount, notificationFacts, resolveTreasureEntry, treasureNotificationTarget } from '../../src/domain/notifications/providers';

import { observeTreasureSave, claimTreasureOnSave } from '../../src/domain/events/treasure-settlement';

const now = Date.UTC(2026, 11, 7, 12);
function fixture(): Save {
  return {
    profile: { coins: 40, hints: 1, undos: 0, jokers: 0, rewards: [], wins: 24 },
    platform: { completedCampaign: Array.from({ length: 24 }, (_, i) => campaignId(i + 1)) },
    attempt: { id: 'actual-saved', board: { phase: 'playing' }, telemetry: { started: true } },
    settings: { sfx: true, haptics: true, reducedMotion: true },
    meta: { version: 1, dailyDates: [], dailyStreak: 0, winCycle: 0, cycles: 0 },
  } as unknown as Save;
}

describe('notification preferences and return rights', () => {
  it('migrates only already granted categories and a refusal stays a refusal', () => {
    const save = fixture();
    save.dailyReminder = { enabled: false, invited: true, entryAnswered: true, time: '13:15' };
    expect(notificationState(save)).toMatchObject({ enabled: false, guide: { answer: 'disabled' } });
    qualifyNotificationGuide(save, now);
    expect(mayShowNotificationGuide(notificationState(save), now)).toBe(false);
    delete save.notifications;
    save.dailyReminder.enabled = true;
    expect(notificationState(save)).toMatchObject({ enabled: true, explicitDaily: true,
      categories: { daily: true, rewards: false, timed: false, return: false } });
    expect(validNotifications(notificationState(save))).toBe(true);
  });

  it('requires meaningful interaction and a fresh interaction after a seven day delay', () => {
    const save = fixture(), state = notificationState(save);
    expect(mayShowNotificationGuide(state, now)).toBe(false);
    qualifyNotificationGuide(save, now);
    expect(mayShowNotificationGuide(state, now)).toBe(true);
    Object.assign(state.guide, { shown: 1, lastAt: now, answer: 'later' });
    expect(mayShowNotificationGuide(state, now + 8 * DAY)).toBe(false);
    qualifyNotificationGuide(save, now + DAY);
    expect(mayShowNotificationGuide(state, now + 7 * DAY)).toBe(true);
    state.permission = 'denied';
    expect(mayShowNotificationGuide(state, now + 8 * DAY)).toBe(false);
  });

  for (const [days, tier, coins, hints, undos] of [[7, 7, 100, 0, 1], [14, 14, 150, 1, 0], [47, 30, 200, 1, 1]]) {
    it('freezes and claims exactly one gift after ' + days + ' days without permission', () => {
      const save = fixture(), active = structuredClone(save.attempt);
      recordMeaningfulPlay(save, now);
      expect(observeReturnGift(save, now + 7 * DAY - 1)).toBeUndefined();
      const date = now + days * DAY;
      expect(observeReturnGift(save, date)).toMatchObject({ tier, episode: now });
      expect(observeReturnGift(save, date + 31 * DAY)?.tier).toBe(tier);
      const restarted = JSON.parse(JSON.stringify(save)) as Save;
      expect(claimReturnGift(restarted, now + 1, date)).toBeUndefined();
      expect(claimReturnGift(restarted, now, date)).toMatchObject({ coins, hints, undos });
      expect(claimReturnGift(restarted, now, date)).toBeUndefined();
      expect(restarted.profile).toMatchObject({ coins: 40 + coins, hints: 1 + hints, undos, rewards: [giftReceipt(now)] });
      expect(restarted.attempt).toEqual(active);
      recordMeaningfulPlay(restarted, date);
      expect(observeReturnGift(restarted, date + 29 * DAY)).toBeUndefined();
      expect(observeReturnGift(restarted, date + 30 * DAY)?.tier).toBe(30);
    });
  }

  it.each([7, 14, 30] as const)('preserves D%d when a move wins the race with presentation', tier => {
    const save = fixture(), state = notificationState(save);
    const nowElapsed = 42_000;
    recordMeaningfulPlay(save, now, { boot: 7, elapsed: nowElapsed });
    state.permission = 'denied';
    const returnAt = now + tier * DAY;
    const clock = { boot: 7, elapsed: nowElapsed + tier * DAY };
    const before = structuredClone(save);
    observeReturnGift(before, returnAt, clock);
    recordMeaningfulPlay(before, returnAt, clock);
    recordMeaningfulPlay(save, returnAt, clock, false);
    expect(state.lastPlay).toBe(returnAt);
    expect(state.gift).toBeUndefined();
    expect(state.pendingGift?.gift).toEqual(before.notifications?.gift);
    const restarted = JSON.parse(JSON.stringify(save)) as Save;
    expect(validNotifications(restarted.notifications!)).toBe(true);
    expect(observeReturnGift(restarted, returnAt, clock)).toEqual(before.notifications?.gift);
    expect(restarted.profile).toEqual(before.profile);
    expect(claimReturnGift(restarted, now, returnAt)).toBeDefined();
    expect(claimReturnGift(restarted, now, returnAt)).toBeUndefined();
  });

  it('validates deferred clocks before issuing or upgrading a right', () => {
    const save = fixture(), state = notificationState(save);
    state.enabled = state.categories.return = true;
    recordMeaningfulPlay(save, now, { boot: 10, elapsed: 5000 });
    recordMeaningfulPlay(save, now + 7 * DAY, undefined, false);
    expect(observeReturnGift(save, now + 7 * DAY)).toBeUndefined();
    expect(observeReturnGift(save, now + 7 * DAY, { boot: 10, elapsed: 10_000 })).toBeUndefined();
    expect(state.pendingGift).toBeUndefined();
    expect(state.gift).toBeUndefined();
    expect(save.profile.rewards).toEqual([]);
  });

  it('moves an earned Treasure notification through rollover without changing its right or wallet', () => {
    const save = fixture(), state = notificationState(save);
    state.enabled = state.categories.timed = true;
    const start = Date.UTC(2026, 11, 7), end = start + 7 * DAY;
    const progress = observeTreasureSave(save, now)!;
    const period = progress.current!;
    const gift = period.config.gifts[0];
    period.progress = gift.target;
    const origin = { start, version: period.config.version, item: gift.id };
    const target = treasureNotificationTarget(origin);
    const initial = structuredClone(save);
    const projected = notificationFacts(save, state, end - 1);
    const first = projected.find(fact => fact.reason === 'treasure.chest')!;
    const forecast = projected.find(fact => fact.reason === 'treasure.archive')!;
    expect(first).toMatchObject({ route: 'treasure', target, expires: end });
    expect(forecast).toMatchObject({ route: 'treasure-archive', target, available: end, dedup: first.dedup });
    expect(resolveTreasureEntry(save, state, end - 1, { ...first, expires: first.entryExpires! })?.route).toBe('treasure');
    const after = notificationFacts(save, state, end);
    expect(after.find(fact => fact.reason === 'treasure.chest')).toBeUndefined();
    expect(after.find(fact => fact.reason === 'treasure.archive')).toMatchObject({ target, dedup: first.dedup });
    const legacyTarget = start + ':' + gift.id;
    expect(resolveTreasureEntry(save, state, end, {
      reason: 'treasure.chest', route: 'treasure', key: 'treasure.chest:' + legacyTarget,
      target: legacyTarget, expires: end + DAY,
    })).toMatchObject({ route: 'treasure-archive', target });
    expect(resolveTreasureEntry(save, state, end, { ...first, expires: first.entryExpires! }))
      .toMatchObject({ route: 'treasure-archive', target });
    expect(save).toEqual(initial);
    expect(claimTreasureOnSave(save, origin, end)?.origin).toEqual(origin);
    expect(claimTreasureOnSave(save, origin, end)).toBeUndefined();
    expect(resolveTreasureEntry(save, state, end, { ...first, expires: first.entryExpires! })).toBeUndefined();
    expect(save.attempt).toEqual(initial.attempt);
  });

  it('checks monotonic age and cannot grant after a backwards wall clock', () => {
    const save = fixture();
    recordMeaningfulPlay(save, now, { boot: 1, elapsed: 5000 });
    expect(observeReturnGift(save, now - DAY, { boot: 1, elapsed: 6000 })).toBeUndefined();
    expect(observeReturnGift(save, now + 9 * DAY, { boot: 1, elapsed: 6000 })).toBeUndefined();
    expect(observeReturnGift(save, now + 9 * DAY, { boot: 1, elapsed: 9 * DAY + 5000 })?.tier).toBe(7);
  });

  it('targets actual dates and state without advertising a projected gift', () => {
    const save = fixture(), state = notificationState(save);
    recordMeaningfulPlay(save, now);
    expect(notificationFacts(save, state, now)).toEqual([]);
    Object.assign(state, { enabled: true, categories: { daily: true, rewards: true, timed: true, return: true } });
    const facts = notificationFacts(save, state, now);
    expect(facts.map(row => row.reason)).toEqual(expect.arrayContaining([
      'daily.new', 'cosmetic.near', 'resume.saved', 'return.d1', 'return.d3', 'return.d7', 'return.d14', 'return.d30',
    ]));
    expect(facts.some(row => row.reason === 'return.gift' || row.reason === 'lives.refill')).toBe(false);
    expect(facts.find(row => row.reason === 'cosmetic.near')).toMatchObject({ target: 'rowan', values: { winsPhrase: 'одна первая победа' } });
    observeReturnGift(save, now + 7 * DAY);
    const returned = notificationFacts(save, state, now + 7 * DAY).filter(row => row.comeback);
    expect(returned).toHaveLength(1);
    expect(returned[0]).toMatchObject({ reason: 'return.gift', route: 'gift', values: { giftContents: '100 монет и отмена' } });
  });

  it('forecasts only a claimable tier and leaves wallet and episode unchanged', () => {
    const save = fixture(), state = notificationState(save);
    recordMeaningfulPlay(save, now, { boot: 1, elapsed: 5000 });
    state.enabled = state.categories.return = true;
    const readTiers = () => notificationFacts(save, state, now).filter(row => row.forecastTier).map(row => row.forecastTier);
    const wallet = structuredClone(save.profile);
    expect(readTiers()).toEqual([7, 14, 30]);
    expect(save.profile).toEqual(wallet);
    expect(state.gift).toBeUndefined();
    state.lastGiftClaimAt = now - 15 * DAY;
    expect(readTiers()).toEqual([30]);
    state.lastGiftClaimAt = 0;
    save.profile.rewards.push(giftReceipt(now));
    expect(readTiers()).toEqual([]);
    save.profile.rewards.pop();
    observeReturnGift(save, now + 30 * DAY, { boot: 1, elapsed: 30 * DAY + 5000 });
    expect(readTiers()).toEqual([]);
    expect(state.gift?.tier).toBe(30);
  });

  it('uses separate UTC week-ending and week-start occurrences', () => {
    const save = fixture(), state = notificationState(save);
    const sunday = Date.UTC(2026, 11, 6, 19), monday = Date.UTC(2026, 11, 7);
    state.enabled = state.categories.rewards = true;
    recordMeaningfulPlay(save, sunday);
    scheduleTasks(save, sunday, m1WeekRows(6));
    const before = notificationFacts(save, state, sunday);
    expect(before.find(row => row.reason === 'tasks.rollover')).toMatchObject({ expires: monday, target: 'week:2026-11-30' });
    expect(before.find(row => row.reason === 'tasks.weekstart')).toMatchObject({ available: monday, target: 'week:2026-12-07' });
    const after = notificationFacts(save, state, monday);
    expect(after.some(row => row.reason === 'tasks.rollover')).toBe(false);
    expect(after.find(row => row.reason === 'tasks.weekstart')?.available).toBe(monday);
    scheduleTasks(save, monday, m1WeekRows(0));
    expect(taskRewardState(save, monday).week?.startUtc).toBe('2026-12-07');
    expect(save.dailyTasks?.weeks.map(week => week.startUtc)).toEqual(['2026-11-30', '2026-12-07']);
  });

  it.each([[1, 'монета'], [2, 'монеты'], [5, 'монет'], [11, 'монет'], [21, 'монета']] as const)(
    'declines %d correctly in notification values', (amount, word) =>
      expect(notificationCount(amount, 'монета', 'монеты', 'монет')).toBe(amount + ' ' + word));

  it('projects real timer restoration only on the live lives profile and invalidates a paid change', () => {
    const before = fixture(), save = structuredClone(before), state = notificationState(save);
    state.enabled = true;
    state.categories.rewards = true;
    save.campaignLives = { version: 2, remaining: 0, observedAt: now, refillAt: now + LIVES_RULES.refillMs, earnedCredits: 0 };
    trackLifeNotification(before, save, now, 'mode_switch');
    const fullAt = now + LIVES_RULES.max * LIVES_RULES.refillMs;
    expect(state.lifeCycle).toEqual({ fullAt });
    const planned = notificationFacts(save, state, now).find(row => row.reason === 'lives.refill');
    if (LIVES_PREVIEW) expect(planned).toMatchObject({ route: 'lives', target: String(fullAt), available: fullAt });
    else expect(planned).toBeUndefined();
    const depleted = structuredClone(save);
    save.campaignLives = { ...save.campaignLives, remaining: 1 };
    trackLifeNotification(depleted, save, now + 5000, 'life_refill');
    expect(state.lifeCycle).toBeUndefined();
    expect(notificationFacts(save, state, now).some(row => row.reason === 'lives.refill')).toBe(false);
  });

});
