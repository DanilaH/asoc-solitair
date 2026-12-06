import { describe, expect, it } from 'vitest';
import { campaignMilestones } from '../../src/domain/campaign-curriculum';
import { activeCozyCosmetic, cozyCosmetics, cozyCosmeticUnlocked } from '../../src/domain/cozy-cosmetics';
import { campaignId } from '../../src/domain/progression';
import { victoryGoals } from '../../src/app/curriculum-victory';
import type { Save } from '../../src/domain/types';

describe('cozy campaign cosmetics', () => {
  it('locks at every preceding first-clear count and derives restored access at the exact threshold', () => {
    for (const item of cozyCosmetics) {
      const save = {
        platform: { completedCampaign: Array.from({ length: item.clears - 1 }, (_, index) => campaignId(index + 1)) },
        meta: { dailyDates: ['2026-12-01'] },
        settings: { cozyCosmetic: item.id },
      } as Save;
      save.platform!.completedCampaign.push(campaignId(item.clears + 1), campaignId(1));
      expect(cozyCosmeticUnlocked(save, item.id)).toBe(false);
      expect(activeCozyCosmetic(save)).toBeUndefined();
      save.platform!.completedCampaign.push(campaignId(item.clears));
      expect(cozyCosmeticUnlocked(save, item.id)).toBe(true);
      expect(activeCozyCosmetic(save)).toBe(item.id);
    }
  });
  it('keeps all mechanical goals, groups the simultaneous fifth clear, and continues beyond the last lesson', () => {
    expect(victoryGoals.map(goal => goal.end)).toEqual([...new Set(victoryGoals.map(goal => goal.end))]);
    for (const mechanic of campaignMilestones) {
      expect(victoryGoals.find(goal => goal.end === mechanic.level - 1)?.feature).toBe(mechanic.feature);
    }
    expect(victoryGoals.find(goal => goal.end === 5)?.title).toBe('Ежедневная раздача и Лён и дерево');
    expect(victoryGoals.slice(-2).map(item => item.end)).toEqual([100,150]);
  });
});
