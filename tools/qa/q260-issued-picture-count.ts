import assert from 'node:assert/strict';
import { campaignDeals, selectCampaignDeal } from '../../src/content/campaign';
import { freshSave } from '../../src/domain/engine';
import { campaignId } from '../../src/domain/progression';
import { puzzleHalf } from '../../src/domain/puzzle-pairs';
import { cardArtwork } from '../../src/game/art';

const levels = campaignDeals.map((target, index) => {
  const level = index + 1;
  const save = freshSave(target, `q260-issued-${level}`);
  save.platform = { receipts: [], continueCredits: 0, continuedAttempts: [], winsSinceInterstitial: 0, lastFullscreenAt: 0,
    completedCampaign: Array.from({ length: index }, (_, n) => campaignId(n + 1)) };
  const deal = selectCampaignDeal(save, target);
  assert.equal(deal.campaignLevel, level);
  const groups = new Map<string, { label: string; members: { name: string; artwork?: string }[] }>();
  for (const card of Object.values(deal.cards)) {
    if (puzzleHalf(deal, card.id)) continue;
    let group = groups.get(card.category);
    if (!group) groups.set(card.category, group = { label: card.category, members: [] });
    if (card.leader) group.label = card.text;
    else group.members.push({ name: card.text, artwork: cardArtwork(card, deal) });
  }
  return { level, dealId: deal.id, categories: [...groups.values()].filter(group => group.members.length).map(group => ({
    ...group, mode: group.members.every(card => card.artwork) ? 'pictures' as const :
      group.members.some(card => card.artwork) ? 'mixed' as const : 'words' as const,
  })) };
});

const count = (rows: typeof levels) => {
  const counts = { pictures: 0, mixed: 0, words: 0 };
  for (const { categories } of rows) for (const { mode } of categories) counts[mode]++;
  return counts;
};
if (process.argv.includes('--homogeneous')) {
  assert.equal(count(levels).mixed, 0);
  assert(count(levels.slice(0, 30)).pictures > 0);
}
console.log(JSON.stringify({ range: levels.length, early: count(levels.slice(0, 30)), all: count(levels), levels }, null, 2));
