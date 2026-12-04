import { describe, expect, it } from 'vitest';
import { lesson } from '../../src/app/tutorial';
import { introDeal } from '../../src/content/intro';
import { dispatch, freshSave } from '../../src/domain/engine';
import { campaignId, dailyTasksAvailable, helperUnlocked, RELEASE_UNLOCK } from '../../src/domain/progression';
import { platformState } from '../../src/domain/services';
import { CAMPAIGN_CURRICULUM, campaignCurriculum, campaignFeatureAvailable, campaignMilestones, curriculumAt, nextCampaignMilestone } from '../../src/domain/campaign-curriculum';
import { campaignReserve } from '../../src/domain/campaign-reserve';
import { acceptedGameplay267, ACCEPTED_GAMEPLAY_267, RC255_POLICY } from '../../src/config/release-candidate';
import { archivedCampaignCore, campaignDeals, findDeal, selectCampaignDeal } from '../../src/content/campaign';
import { release255Core } from '../../src/content/release255';

describe('issue 267 curriculum and reserve candidates', () => {
  it.skipIf(!acceptedGameplay267)('issues the accepted schedule on new IDs while preserving code84 saves', () => {
    const issued = (level: number) => {
      const base = campaignDeals[level - 1], save = freshSave(base, `curriculum-${level}`);
      save.platform = { receipts: [], continueCredits: 0, continuedAttempts: [], winsSinceInterstitial: 0, lastFullscreenAt: 0,
        completedCampaign: Array.from({ length: level - 1 }, (_, index) => campaignId(index + 1)) };
      return { save, deal: selectCampaignDeal(save, base) };
    };
    const l3 = issued(3), l4 = issued(4), l8 = issued(8), l13 = issued(13);
    for (const { deal } of [l3, l4, l8, l13]) {
      expect(deal.id).toContain(`-${ACCEPTED_GAMEPLAY_267}`);
      expect(deal.curriculum).toBe(CAMPAIGN_CURRICULUM);
    }
    expect([l3.deal.training, l4.deal.training, l8.deal.training, l13.deal.training])
      .toEqual(['hint', undefined, 'undo', 'joker']);
    expect(helperUnlocked(l3.save, 'hint', l3.deal)).toBe(true);
    expect(helperUnlocked(l3.save, 'undo', l3.deal)).toBe(false);
    expect(helperUnlocked(l8.save, 'undo', l8.deal)).toBe(true);
    expect(helperUnlocked(l8.save, 'joker', l8.deal)).toBe(false);
    expect(helperUnlocked(l13.save, 'joker', l13.deal)).toBe(true);
    l8.save.attempt = freshSave(l8.deal, 'issued-undo').attempt;
    l8.save.profile.undos = 3;
    const firstAction = lesson(l8.save, l8.deal)?.action;
    expect(firstAction).toBeDefined();
    const played = dispatch(l8.save, firstAction!, l8.deal);
    expect(played.accepted).toBe(true);
    expect(lesson(played.next, l8.deal)).toMatchObject({ attention: 'undo', copy: expect.stringContaining('бесплатно') });
    expect(dispatch(played.next, { type: 'undo' }, l8.deal).next.profile.undos).toBe(3);
    l13.save.attempt = freshSave(l13.deal, 'issued-joker').attempt;
    expect(lesson(l13.save, l13.deal)).toMatchObject({ attention: 'joker', copy: expect.stringContaining('бесплатно') });

    const l17 = issued(17), l18 = issued(18), l21 = issued(21);
    expect(RELEASE_UNLOCK).toEqual({ bonus: 4, combo: 5, foundation: 18, daily: 6, tasks: 19, tableau: 22, recovery: 36 });
    expect(l17.deal.bonusSlots?.foundation).toBeUndefined();
    expect(l21.deal.bonusSlots?.tableau).toBeUndefined();
    expect(dailyTasksAvailable(l18.save)).toBe(false);
    expect(dailyTasksAvailable(issued(19).save)).toBe(true);

    const old = release255Core(8, archivedCampaignCore(8)).byLevel.get(8)![0].deal;
    expect(old.id).toContain(`-${RC255_POLICY}`);
    expect(findDeal(old.id)).toEqual(old);
  });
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

  it('only changes marked deals and grants the first Undo practice without spending an old charge', () => {
    const deal = { ...introDeal, curriculum: CAMPAIGN_CURRICULUM, campaignLevel: 8, training: 'undo' } as const;
    const save = freshSave(deal, 'c267-undo');
    const complete = platformState(save).completedCampaign;
    complete.push(...Array.from({ length: 6 }, (_, i) => campaignId(i + 1)));
    expect(helperUnlocked(save, 'undo', deal)).toBe(false);
    expect(helperUnlocked(save, 'undo', { ...deal, curriculum: undefined })).toBe(true);
    complete.push(campaignId(7));
    expect(helperUnlocked(save, 'undo', deal)).toBe(true);
    save.profile.undos = 3;
    const first = dispatch(save, deal.winningPath[0], deal);
    expect(first.accepted).toBe(true);
    const demo = dispatch(first.next, { type: 'undo' }, deal);
    expect(demo.accepted).toBe(true);
    expect(demo.next.profile.undos).toBe(3);
    const again = dispatch(demo.next, deal.winningPath[0], deal);
    const paid = dispatch(again.next, { type: 'undo' }, deal);
    expect(paid.accepted).toBe(true);
    expect(paid.next.profile.undos).toBe(2);
  });
});
