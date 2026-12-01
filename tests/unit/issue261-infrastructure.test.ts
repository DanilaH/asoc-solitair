import { expect, it, vi } from 'vitest';
import { validAdDealId } from '../../src/domain/ad-identity';
import { parseFullscreenShown, parseReceipt } from '../../src/domain/services';
import { freshSave } from '../../src/domain/engine';
import { campaignDeals } from '../../src/content/campaign';
import { createCommittedAnalytics, readAnalyticsJournal, stageMilestone } from '../../src/platform/committed-analytics';
import { SaveStore } from '../../src/platform/storage';
import { eligibleReview, reminderSettings, reviewExperience, validReminderTime } from '../../src/domain/engagement';

it('retains the exact long immutable ad identity while bounding offer and receipt tokens separately', () => {
  for (const penalty of ['p10', 'm5']) {
    const dealId = `campaign-ha4-98-1004603-0de94264cf7ba92e-b0abdeb4-pt253-semantic-v1-r15-budget-${penalty}-core-stage1-v1-rc255-v1-m1`;
    expect(dealId.length).toBeGreaterThan(100);
    const receipt = { schema: 1, id: 'receipt-1', attempt: 'attempt-1', mode: 'campaign', placement: 'hint', dealId };
    expect(parseReceipt(receipt)).toEqual(receipt);
    expect(parseFullscreenShown({ ...receipt, kind: 'rewarded', shownAt: 123 }).dealId).toBe(dealId);
    expect(() => parseReceipt({ ...receipt, attempt: dealId })).toThrow();
    expect(() => parseReceipt({ ...receipt, dealId: '/' + dealId })).toThrow();
  }
  expect(validAdDealId('x'.repeat(161))).toBe(false);
});

it('delivers only confirmed snapshots and retries with the same id after a rejected SDK report', async () => {
  vi.useFakeTimers();
  const deal = campaignDeals[0];
  let raw: string | null = null, fail = false;
  const store = new SaveStore({
    async getItem() { return raw; },
    async setItem(_, value) { if (fail) throw Error('disk'); raw = value; },
    async removeItem() { raw = null; },
  }, deal, () => freshSave(deal, 'attempt-1'));
  const report = vi.fn().mockResolvedValueOnce({ accepted: false }).mockResolvedValue({ accepted: true });
  const delivery = createCommittedAnalytics(store, undefined, { report });
  try {
    await store.open();
    store.onChange = delivery.notify;
    fail = true;
    await expect(store.mutate(next => stageMilestone(next, 'level_start', {}, 'level-start:attempt-1'))).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(0);
    expect(report).not.toHaveBeenCalled();
    fail = false;
    await store.mutate(next => stageMilestone(next, 'level_start', {}, 'level-start:attempt-1'));
    await vi.advanceTimersByTimeAsync(0);
    expect(store.state.analyticsJournal?.pending).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(report).toHaveBeenCalledTimes(2);
    expect(report.mock.calls[0][0]).toEqual(report.mock.calls[1][0]);
    expect(store.state.analyticsJournal?.pending).toHaveLength(0);
  } finally { delivery.destroy(); vi.useRealTimers(); }
});

it('bounds the milestone queue and discards malformed optional analytics without erasing the game', () => {
  const save = freshSave(campaignDeals[0], 'attempt-1');
  for (let i = 0; i < 70; i++) stageMilestone(save, 'helper_used', { helper: 'hint' }, `helper:${i}`);
  expect(save.analyticsJournal).toMatchObject({ dropped: 6 });
  expect(save.analyticsJournal?.pending).toHaveLength(64);
  save.analyticsJournal!.pending[0].params.rawSave = 'private';
  expect(readAnalyticsJournal(save.analyticsJournal)?.dropped).toBe(7);
});

it('uses one opted-in daily time and requires qualified play and a fresh review allowance', () => {
  expect(reminderSettings()).toEqual({ enabled: false, time: '19:00', invited: false });
  expect(['00:00', '23:59', '24:00', '7:00'].map(validReminderTime)).toEqual([true, true, false, false]);
  const now = 100 * 86_400_000, state = { ...reviewExperience(), sessions: 2, activeMs: 600_000 };
  expect(eligibleReview(state, now)).toBe(true);
  expect(eligibleReview({ ...state, activeMs: 599_999 }, now)).toBe(false);
  expect(eligibleReview({ ...state, attempts: 2 }, now)).toBe(false);
  expect(eligibleReview({ ...state, lastPrepareFailure: now - 1000 }, now)).toBe(false);
  expect(eligibleReview({ ...state, lastAttempt: now - 29 * 86_400_000 }, now)).toBe(false);
  expect(eligibleReview({ ...state, reservation: { token: 'review', at: now } }, now)).toBe(false);
});
