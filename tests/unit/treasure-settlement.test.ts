import { describe, expect, it } from 'vitest';
import { campaignDeals } from '../../src/content/campaign';
import { freshSave } from '../../src/domain/engine';
import { campaignId } from '../../src/domain/progression';
import { applyReceipt, parseReceipt, platformState } from '../../src/domain/services';
import { TREASURE_EPOCH, TREASURE_WEEK_MS, treasureAction, validTreasureProgress } from '../../src/domain/events/treasure';
import { claimTreasureOnSave, observeTreasureSave, reserveTreasureOnSave } from '../../src/domain/events/treasure-settlement';
import { SaveStore } from '../../src/platform/storage';

const makeSave = (wins: number) => {
  const save = freshSave(campaignDeals[0], 'treasure-test');
  platformState(save).completedCampaign = Array.from({ length: wins }, (_, index) => campaignId(index + 1));
  return save;
};

describe('Treasure SaveStore settlement', () => {
  it('preserves old saves and opens only after the canonical first 15 wins', () => {
    const save = makeSave(14);
    platformState(save).completedCampaign.push(campaignId(16));
    expect(observeTreasureSave(save, TREASURE_EPOCH)).toBeUndefined();
    expect(save.events?.treasure).toBeUndefined();
    platformState(save).completedCampaign.push(campaignId(15));
    const progress = observeTreasureSave(save, TREASURE_EPOCH);
    expect(progress?.current?.config.id).toBe('coins');
    expect(validTreasureProgress(progress!)).toBe(true);
  });

  it('commits an old earned right and its receipt once across a restart and a write failure', async () => {
    let raw: string | null = null;
    let fail = false;
    const adapter = {
      getItem: async () => raw,
      setItem: async (_key: string, value: string) => {
        if (fail) throw Error('simulated write failure');
        raw = value;
      },
      removeItem: async () => { raw = null; },
    };
    const deal = campaignDeals[0], start = TREASURE_EPOCH, nextWeek = start + TREASURE_WEEK_MS;
    const store = new SaveStore(adapter, deal, () => makeSave(15), 'treasure-test-save');
    await store.open();
    const before = store.state.profile.coins;
    const opportunity = 'treasure-opportunity';
    await store.mutate(save => {
      const progress = observeTreasureSave(save, start)!;
      const free = treasureAction(progress.current!, start, start)!;
      expect(claimTreasureOnSave(save, free.origin, start)?.reward).toEqual({ coins: 50 });
      const step = treasureAction(save.events!.treasure!.current!, start, start)!;
      expect(reserveTreasureOnSave(save, step.origin, opportunity, start)).toBe(true);
    });
    const reopened = new SaveStore(adapter, deal, () => makeSave(0), 'treasure-test-save');
    await reopened.open();
    const receipt = parseReceipt({ schema: 1, id: 'earned-treasure', attempt: opportunity, opportunity,
      dealId: deal.id, mode: 'campaign', placement: 'treasure-step' });
    const settle = () => reopened.mutate(save => applyReceipt(save, receipt, { offerNow: nextWeek }));
    fail = true;
    await expect(settle()).rejects.toThrow('Не удалось сохранить');
    expect(reopened.state.profile.coins).toBe(before + 50);
    expect(reopened.state.platform?.receipts).not.toContain(receipt.id);
    fail = false;
    await expect(settle()).resolves.toBe('applied');
    await expect(settle()).resolves.toBe('already-applied');
    expect(reopened.state.profile.coins).toBe(before + 350);
    expect(reopened.state.platform?.receipts).toEqual([receipt.id]);
    expect(reopened.state.events?.treasure?.current?.step).toBe(0);
    expect(reopened.state.events?.treasure?.archive).toEqual([]);
  });
});
