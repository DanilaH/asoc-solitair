import { expect, it, vi } from 'vitest';
import { campaignDeals } from '../../src/content/campaign';
import { freshSave } from '../../src/domain/engine';
import { applyReceipt } from '../../src/domain/services';
import { SaveStore } from '../../src/platform/storage';
import { validEvent } from '../../src/platform/analytics';
import { createCommittedAnalytics, readAnalyticsJournal, stageMilestone } from '../../src/platform/committed-analytics';
import { analyticsContext, balances, hasCommittedReward, resourceChanges, stageProduct } from '../../src/platform/product-analytics';

const deal = campaignDeals[0];
const newSave = () => freshSave(deal, 'attempt-264');
const context = (save = newSave()) => analyticsContext(save, deal, 'session-264', 31);

it('accepts versioned schemas with canonical level, rejects arbitrary fields or free text and retains schema 1 rows', () => {
  const save = newSave();
  expect(context(save).level).toBe(deal.campaignLevel);
  stageMilestone(save, 'level_start', {}, 'legacy');
  stageProduct(save, 'feature_unlocked', context(save), { feature: 'bonus', threshold: 1 }, 'current');
  expect(readAnalyticsJournal(save.analyticsJournal)?.pending.map(row => row.id)).toEqual(['legacy', 'current']);
  expect(validEvent('level_presented', { ...context(save), note: 'arbitrary' })).toBe(false);
  expect(validEvent('tutorial_step', { ...context(save), phase: 'shown', lessonId: 'Произвольный текст', accepted: 0, rejected: 0 })).toBe(false);
  save.attempt.daily = { dayId: '2026-12-02', contentVersion: 8 };
  expect(context(save)).toMatchObject({ mode: 'daily', dayId: '2026-12-02' });
  expect(context(save)).not.toHaveProperty('level');
});

it('accounts for multi-resource awards and splits the actual paid components without treating pending combo as money', () => {
  const save = newSave(), before = balances(save);
  save.profile.coins += 44;
  save.profile.hints += 2;
  const rows = resourceChanges(before, balances(save), 'transaction-264', 'win', 'earned', [
    { resource: 'coins', source: 'win', delta: 10 },
    { resource: 'coins', source: 'remaining_moves', delta: 30 },
    { resource: 'coins', source: 'campaign_combo', delta: 4 },
  ]);
  expect(rows.map(row => [row.resource, row.source, row.delta])).toEqual([
    ['coins', 'win', 10], ['coins', 'remaining_moves', 30], ['coins', 'campaign_combo', 4], ['hints', 'win', 2],
  ]);
  for (const row of rows) {
    expect(Number(row.balanceBefore) + Number(row.delta)).toBe(row.balanceAfter);
    expect(validEvent('resource_changed', { ...context(save), ...row })).toBe(true);
  }
  expect(resourceChanges(before, before, 'same', 'combo_pending', 'earned')).toEqual([]);
});

it('retains bounded Treasure period and step dimensions through the committed journal', () => {
  const save = newSave(), base = context(save);
  const dimensions = { periodId: '2026-11-30', configVersion: 3, stepKind: 'rewarded', stepIndex: 2 };
  stageProduct(save, 'meta_event', base, { feature: 'treasure', action: 'claimed', itemId: 'coins-s2',
    transactionId: 'receipt-266', ...dimensions }, 'treasure:claim:receipt-266');
  stageProduct(save, 'ad_funnel', base, { format: 'rewarded', phase: 'grant', placement: 'treasure-step',
    reason: 'receipt_committed', opportunity: 'opportunity-266', sdkMode: 'test', receiptId: 'receipt-266', ...dimensions },
  'treasure:grant:receipt-266');
  expect(readAnalyticsJournal(save.analyticsJournal)?.pending.map(row => row.id))
    .toEqual(['treasure:claim:receipt-266', 'treasure:grant:receipt-266']);
  expect(validEvent('engagement_event', { ...base, feature: 'treasure', action: 'reminder_enabled' })).toBe(true);
});

it('keeps accounting rows ahead of a burst of optional milestones and exposes drops', () => {
  const save = newSave(), base = context(save);
  stageProduct(save, 'level_win', base,
    { reason: 'first_win', initialBudget: 9, transfers: 9, draws: 0, recycles: 0, rejected: 0, helpers: 0, continues: 0, restarts: 0, partial: false, firstWin: true },
    'win');
  for (let i = 0; i < 300; i++) stageProduct(save, 'meta_event', base,
    { feature: 'daily_task', action: 'completed', itemId: 'task-' + i }, 'task:' + i);
  expect(save.analyticsJournal?.pending).toHaveLength(192);
  expect(save.analyticsJournal?.pending[0].id).toBe('win');
  expect(save.analyticsJournal?.dropped).toBe(109);
});

it('keeps a disabled or delayed bridge off the game path and removes only acknowledged IDs without invalidating the game revision', async () => {
  vi.useFakeTimers();
  let raw: string | null = null;
  const writer = { async getItem() { return raw; }, async setItem(_: string, value: string) { raw = value; }, async removeItem() { raw = null; } };
  const store = new SaveStore(writer, deal, newSave);
  let resolve!: (response: { accepted: boolean }) => void;
  const report = vi.fn().mockResolvedValueOnce({ accepted: false, reason: 'disabled' })
    .mockImplementationOnce(() => new Promise(done => { resolve = done; }))
    .mockResolvedValue({ accepted: true });
  const delivery = createCommittedAnalytics(store, undefined, { report });
  try {
    await store.open();
    store.onChange = delivery.notify;
    await store.mutate(next => stageProduct(next, 'deal_issued', context(next), { reason: 'first', variant: deal.id }, 'deal'));
    await vi.advanceTimersByTimeAsync(0);
    expect(report).toHaveBeenCalledTimes(1);
    expect(store.state.analyticsJournal?.pending.map(row => row.id)).toEqual(['deal']);
    delivery.resume();
    await vi.advanceTimersByTimeAsync(30_000);
    await vi.advanceTimersByTimeAsync(1501);
    await store.mutate(next => { next.profile.coins++; });
    const revision = store.state.revision;
    resolve({ accepted: true });
    await vi.advanceTimersByTimeAsync(0);
    expect(store.state.analyticsJournal?.pending).toHaveLength(0);
    expect(store.state.revision).toBe(revision);
    expect(report.mock.calls[0][0]).toEqual(report.mock.calls[1][0]);
  } finally { delivery.destroy(); vi.useRealTimers(); }
});

it.each(['hint', 'undo', 'continue', 'bonus-foundation', 'bonus-tableau', 'life-refill', 'coffee-break',
  'win-double', 'win-triple', 'win-fivefold', 'win-flat', 'shop-free-coins', 'rewarded-theme'])(
  'encodes shown, click, request and committed reward with the same opportunity for %s', placement => {
    const base = context(), opportunity = 'op-264';
    for (const phase of ['shown', 'clicked', 'requested', 'unavailable'])
      expect(validEvent('ad_offer', { ...base, placement, phase, opportunity, availability: 'ready' })).toBe(true);
    expect(validEvent('ad_funnel', { ...base, placement, format: 'rewarded', phase: 'grant', opportunity, sdkMode: 'test',
      elapsedMs: 500, reason: 'receipt_committed', receiptId: 'native-receipt', transactionId: 'native-receipt' })).toBe(true);
  },
);

it('distinguishes a retired or late processed receipt from an actual durable payment', () => {
  const save = newSave();
  const start = balances(save), base = { schema: 1 as const, dealId: deal.id, mode: 'campaign' as const };
  expect(applyReceipt(save, { ...base, id: 'retired', attempt: 'gone-offer', placement: 'win-triple' }, { offerNow: 123 })).toBe('applied');
  expect(save.platform?.receipts).toContain('retired');
  expect(hasCommittedReward(resourceChanges(start, balances(save), 'retired', 'win-triple', 'rewarded'))).toBe(false);
  const receipt = { ...base, id: 'late', attempt: 'retired-attempt', placement: 'hint' as const };
  expect(applyReceipt(save, receipt)).toBe('applied');
  const paid = balances(save);
  expect(hasCommittedReward(resourceChanges(start, paid, 'late', 'hint', 'rewarded'))).toBe(true);
  expect(applyReceipt(save, receipt)).toBe('already-applied');
  expect(hasCommittedReward(resourceChanges(paid, balances(save), 'late', 'hint', 'rewarded'))).toBe(false);
});
