import { describe, expect, it } from 'vitest';
import { acceptedGameplay267 } from '../../src/config/release-candidate';
import { campaignDeals, campaignIssuance, findDeal, selectCampaignDeal } from '../../src/content/campaign';
import { issue267AuthoredEntries } from '../../src/content/issue267-bank';
import { bonusOffer } from '../../src/domain/bonus-slots';
import { curriculumRuleUsed } from '../../src/domain/campaign-curriculum';
import { startCampaignDirector } from '../../src/domain/campaign-director';
import { campaignReserve } from '../../src/domain/campaign-reserve';
import { applyBoard, freshSave } from '../../src/domain/engine';
import { playerActionAllowed } from '../../src/domain/player-actions';
import { campaignId } from '../../src/domain/progression';
import { platformState } from '../../src/domain/services';
import { decodeSave } from '../../src/platform/storage';
import { issuanceDetails } from '../../src/platform/product-analytics';
import { authoringHash } from '../../tools/content/hitapps-authoring';
import { certifySourceRoute } from '../../tools/content/hitapps-source-pipeline';

function playerAt(level: number) {
  const base = campaignDeals[level - 1];
  const save = freshSave(base, 'bank-audit');
  platformState(save).completedCampaign.push(...Array.from({ length: level - 1 }, (_, i) => campaignId(i + 1)));
  return { base, save };
}

describe.skipIf(!acceptedGameplay267)('issued hybrid campaign', () => {
  it('replays every published seed and budget with Rules4 and the independent oracle', () => {
    const entries = [...issue267AuthoredEntries()];
    expect(entries).toHaveLength(87);
    for (const { deal, profile, proof, row } of entries) {
      expect(findDeal(deal.id)).toBe(deal);
      expect(authoringHash(deal.initial)).toBe(proof.boardHash);
      expect(certifySourceRoute(deal, deal.winningPath, proof.reserve)).toMatchObject({
        cost: row.cost, reserve: proof.reserve, routeHash: proof.routeHash, traceHash: proof.traceHash,
      });
      if (deal.campaignProfile) expect(proof.reserve).toBe(campaignReserve(row.cost, deal.difficultyTier!, profile));
      let board = deal.initial;
      let focus = -1;
      for (const [index, action] of deal.winningPath.entries()) {
        expect(playerActionAllowed(board, deal, action), `${deal.id} step ${index}`).toBe(true);
        const advanced = applyBoard(board, action, deal);
        if (typeof advanced === 'string') throw Error(advanced);
        if (row.rule && focus < 0 && advanced.events.some(event => curriculumRuleUsed(row.rule!, board, event))) focus = index;
        board = advanced.board;
      }
      if (row.rule) expect(focus, deal.id).toBeGreaterThanOrEqual(0);
      if (deal.curriculumLesson) expect(focus).toBe(deal.curriculumLesson.focusIndex);
    }
  }, 40_000);

  it('issues all authored lessons and their practice through normal campaign selection', () => {
    const levels = new Set([...issue267AuthoredEntries()].map(({ deal }) => deal.campaignLevel!));
    for (const level of levels) {
      const { base, save } = playerAt(level);
      const deal = selectCampaignDeal(save, base);
      expect(deal.id).toMatch(/-hybrid267-r1-standard$/);
      const attempt = freshSave(deal, 'bank-passport');
      attempt.attempt.issuance = campaignIssuance(save, base, deal);
      expect(attempt.attempt.issuance?.seed?.boardHash).toBe(authoringHash(deal.initial));
      expect(decodeSave(JSON.stringify(attempt), findDeal).attempt).toEqual(attempt.attempt);
    }
  });

  it('offers each slot at its scheduled boundary on Rules4 layouts', () => {
    for (const [level, kind] of [[18, 'foundation'], [22, 'tableau']] as const) {
      const { base, save } = playerAt(level);
      const deal = selectCampaignDeal(save, base);
      expect(deal.initial.rulesVersion).toBe(4);
      expect(bonusOffer(deal, kind)?.coins).toBe(500);
    }
  });

  it('uses a certified support variant after the second loss on an issued XL field', () => {
    const { base, save } = playerAt(17);
    save.campaignDirector = { ...startCampaignDirector(), profile: 'challenge' };
    const first = selectCampaignDeal(save, base);
    expect(first.id).toMatch(/-challenge$/);
    expect(first.initial.stock).toHaveLength(80);
    expect(first.initial.tableau.map(pile => pile.length)).toEqual([6, 7, 8, 9, 10]);
    const previous = freshSave(first, 'xl-challenge').attempt;
    previous.issuance = campaignIssuance(save, base, first);
    previous.director = { restarts: 1, previousLosses: 1, exhausted: true };
    previous.board.phase = 'exhausted';
    previous.board.movesLeft = 0;
    const next = selectCampaignDeal(save, base, previous);
    expect(next.id).toMatch(/-support$/);
    expect(next.initial.stock).toHaveLength(80);
    expect(next.initial.tableau).not.toEqual(first.initial.tableau);
    expect(next.plannedReserve!).toBeGreaterThan(first.plannedReserve!);
    expect(issuanceDetails(freshSave(next, 'xl-support').attempt, next, 'retry').adaptation).toBe('support');
    const lesson = playerAt(80);
    lesson.save.campaignDirector = save.campaignDirector;
    expect(selectCampaignDeal(lesson.save, lesson.base).curriculumLesson?.rule).toBe('hammer');
  });
});
