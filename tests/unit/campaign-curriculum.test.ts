import { describe, expect, it } from 'vitest';
import { campaignCurriculum, campaignFeatureAvailable, campaignMilestones, curriculumAt, nextCampaignMilestone } from '../../src/domain/campaign-curriculum';
import { campaignReserve } from '../../src/domain/campaign-reserve';

describe('issue 267 curriculum and reserve candidates', () => {
  it('has one scheduled action per level and includes all four primary helpers', () => {
    expect(new Set(campaignCurriculum.map(step => step.level)).size).toBe(campaignCurriculum.length);
    expect(campaignMilestones.map(step => step.level)).toEqual([3, 6, 8, 10, 13, 16, 25, 30, 33, 41, 49, 57, 68, 80]);
    expect(curriculumAt(18)).toMatchObject({ feature: 'foundationSlot', kind: 'lesson' });
    expect(curriculumAt(22)).toMatchObject({ feature: 'tableauSlot', kind: 'lesson' });
    expect(curriculumAt(85)).toMatchObject({ feature: 'mastery', kind: 'practice' });
  });

  it('advances the target on the first clear before its lesson and hides the final target after earning it', () => {
    for (const milestone of campaignMilestones) {
      const threshold = milestone.level - 1;
      expect(nextCampaignMilestone(threshold - 1)).toMatchObject({ feature: milestone.feature, remaining: 1 });
      expect(campaignFeatureAvailable(milestone.feature, threshold - 1)).toBe(false);
      expect(campaignFeatureAvailable(milestone.feature, threshold)).toBe(true);
      expect(nextCampaignMilestone(threshold)?.feature).not.toBe(milestone.feature);
    }
    expect(nextCampaignMilestone(79)).toBeUndefined();
  });

  it('keeps difficulty and planned reserve as independent axes for equal cost', () => {
    expect(campaignReserve(60, 'normal', 'standard')).toBe(8);
    expect(campaignReserve(150, 'normal', 'standard')).toBe(15);
    expect(campaignReserve(150, 'hard', 'standard')).toBe(9);
    expect(campaignReserve(150, 'hard', 'support')).toBe(17);
    expect(campaignReserve(150, 'hard', 'challenge')).toBe(5);
    expect(campaignReserve(40, 'superhard', 'challenge')).toBe(1);
    expect(campaignReserve(300, 'normal', 'support')).toBe(28);
  });
});
