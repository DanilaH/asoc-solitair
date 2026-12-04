import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { campaignDeals, campaignIssuance, findDeal, selectCampaignDeal } from '../../src/content/campaign';
import { dailyForCurriculum } from '../../src/content/daily';
import { DAILY_CALENDAR } from '../../src/config/campaign-meta';
import { releaseProfile } from '../../src/config/profile';
import { applyBoard, dispatch, freshSave } from '../../src/domain/engine';
import { beginDeal } from '../../src/domain/campaign';
import { campaignFeatureAvailable, type CurriculumRule } from '../../src/domain/campaign-curriculum';
import { Kind } from '../../src/domain/hitapps-rules';
import { campaignId, completedLevels } from '../../src/domain/progression';
import { authoringHash } from '../content/hitapps-authoring';
import { hybridLevelPlan } from '../content/campaign-hybrid-plan';
import type { Deal } from '../../src/domain/types';

assert.equal(releaseProfile?.id, 'c8-release-v1');

function authoredRules(deal: Deal): CurriculumRule[] {
  const cards = Object.values(deal.initial.hitapps?.cards ?? {});
  const rules: CurriculumRule[] = [];
  if (deal.lock || cards.some(card => card.lock || card.key)) rules.push('keys');
  if ((deal.lock?.requiredKeys.length ?? 0) > 1 || cards.some(card => (card.lock?.required ?? 0) > 1)) rules.push('multiKey');
  if (Object.values(deal.cards).some(card => card.ordered) || cards.some(card => card.order > 0)) rules.push('ordered');
  if (deal.puzzle || deal.hitapps?.assemblies.length) rules.push('puzzle');
  if (deal.frozen || cards.some(card => card.ice > 0)) rules.push('ice');
  if (deal.bound || cards.some(card => card.bound === 2 || card.scissors)) rules.push('bound');
  if (deal.golden || deal.hitapps?.gold) rules.push('gold');
  const starters = Object.values(deal.starter?.cards ?? {});
  if (starters.includes('magnet') || cards.some(card => card.kind === Kind.magnet)) rules.push('magnet');
  if (starters.includes('hammer') || cards.some(card => card.kind === Kind.hammer)) rules.push('hammer');
  return rules;
}

function signature(deal: Deal) {
  return { id: deal.id, version: deal.version, training: deal.training ?? null, tier: deal.difficultyTier ?? null,
    board: authoringHash(deal.initial), content: authoringHash(deal.cards), budget: deal.initial.movesLeft,
    rules: deal.initial.rulesVersion, stock: deal.initial.stock.length, tableau: deal.initial.tableau.map(pile => pile.length),
    terms: authoringHash([deal.hitapps, deal.recovery, deal.bonusSlots, deal.extraHelpers, deal.shufflePolicy, deal.orderedSequences]) };
}

const output = process.argv[2];
assert(output, 'Expected an evidence path');
let save = freshSave(campaignDeals[0], 'issue267-issuance');
const campaign = campaignDeals.map((target, index) => {
  assert.equal(completedLevels(save), index);
  const previous = index ? save.attempt : undefined;
  const deal = selectCampaignDeal(save, target, previous);
  beginDeal(save, deal, 'issue267-issuance-' + (index + 1), previous && findDeal(previous.dealId));
  const passport = campaignIssuance(save, target, deal, previous);
  save.attempt.issuance = passport;
  const prefix = deal.winningPath.slice(0, -1);
  for (const action of prefix) {
    const result = applyBoard(save.attempt.board, action, deal);
    assert(typeof result !== 'string', deal.id + ': ' + result);
    save.attempt.board = result.board;
  }
  // Issuance comparison uses an exact independently authored winning witness.
  // Settle the actual last command so canonical first-clear rights and director
  // history follow the normal domain path. This skips the economy of the prefix.
  const last = deal.winningPath.at(-1);
  assert(last);
  const result = dispatch(save, last, deal);
  assert(result.accepted, deal.id + ': ' + result.reason);
  save = result.next;
  assert.equal(save.attempt.board.phase, 'won', deal.id);
  assert(save.platform?.completedCampaign.includes(campaignId(index + 1)));
  const specials = authoredRules(deal);
  const introducedTooEarly = specials.filter(rule => !campaignFeatureAvailable(rule, index));
  return { level: index + 1, ...signature(deal), policy: passport?.policy, specials, introducedTooEarly,
    total: Object.keys(deal.cards).length, lesson: deal.curriculumLesson?.rule ?? null,
    witnessLength: deal.winningPath.length, plannedReserve: deal.plannedReserve ?? null };
});
assert.equal(campaign.length, 200);
const earlyRules = campaign.filter(row => row.introducedTooEarly.length).map(({ level, id, introducedTooEarly }) => ({ level, id, introducedTooEarly }));
console.log('Campaign rules before their lesson:', JSON.stringify(earlyRules));
const firstDate = Date.parse(DAILY_CALENDAR.first);
const campaignPlan = campaign.map(row => hybridLevelPlan(row.level));
const daily = Array.from({ length: DAILY_CALENDAR.count }, (_, index) => {
  const date = new Date(firstDate + index * 86_400_000).toISOString().slice(0, 10);
  return { date, novice: signature(dailyForCurriculum(date, 5)), graduated: signature(dailyForCurriculum(date, 200)) };
});
assert.equal(daily.length, 400);

const compare = process.argv[3];
const other = compare ? JSON.parse(readFileSync(compare, 'utf8')) as { campaign: typeof campaign; daily: typeof daily } : undefined;
const comparison = other && {
  campaign: campaign.filter((row, i) => authoringHash(row) !== authoringHash(other.campaign[i])).map(row => row.level),
  daily: daily.filter((row, i) => authoringHash(row) !== authoringHash(other.daily[i])).map(row => row.date),
};
writeFileSync(output, JSON.stringify({ campaign, campaignPlan, daily, comparison }, null, 2) + '\n');
console.log('Issue 267 issuance:', campaign.length, 'campaign first clears;', daily.length, 'Daily dates;',
  comparison ? `${comparison.campaign.length} campaign and ${comparison.daily.length} calendar differences` : 'recorded as the control');

if (process.argv.includes('--require-match')) {
  assert(comparison, 'A recorded counterpart is required for issuance acceptance');
  assert.equal(comparison.campaign.length + comparison.daily.length, 0, 'Candidate and production gameplay differ');
}
