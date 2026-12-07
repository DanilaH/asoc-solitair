import { describe, expect, it } from 'vitest';
import { LIVES_PREVIEW, LIVES_RULES } from '../../src/domain/campaign-lives';
import { campaignId } from '../../src/domain/progression';
import type { Save } from '../../src/domain/types';
import { DAY, claimReturnGift, giftReceipt, mayShowNotificationGuide, notificationState,
  observeReturnGift, qualifyNotificationGuide, recordMeaningfulPlay, trackLifeNotification, validNotifications } from '../../src/domain/notifications/state';
import { notificationFacts } from '../../src/domain/notifications/providers';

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
    expect(facts.find(row => row.reason === 'cosmetic.near')).toMatchObject({ target: 'rowan', values: { winsPhrase: '1 первая победа' } });
    observeReturnGift(save, now + 7 * DAY);
    const returned = notificationFacts(save, state, now + 7 * DAY).filter(row => row.comeback);
    expect(returned).toHaveLength(1);
    expect(returned[0]).toMatchObject({ reason: 'return.gift', route: 'gift', values: { giftContents: '100 монет и отмена' } });
  });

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
