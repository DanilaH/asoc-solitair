import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { campaignDeals, campaignIssuance, selectCampaignDeal } from '../../src/content/campaign';
import { cozyTopics } from '../../src/content/cozy-topics';
import { heritageThemes } from '../../src/content/heritage';
import { cozyCosmetics } from '../../src/domain/cozy-cosmetics';
import { dispatch } from '../../src/domain/engine';
import { campaignId } from '../../src/domain/progression';
import { cardArtwork, themedSubjectArt } from '../../src/game/art';
import { profileAt } from '../../tests/fixtures/functional-audit-225';
import type { Deal, Save } from '../../src/domain/types';

function visibleThemedCard(save: Save, deal: Deal, category: string) {
  const board = save.attempt.board;
  const front = [...board.tableau.map(pile => pile.at(-1)), board.waste.at(-1), ...board.foundations.map(pile => pile.at(-1))];
  return front.find(id => id && deal.cards[id]?.category === category && !deal.cards[id].leader && themedSubjectArt(deal.cards[id]));
}

const levels = [6, 7, 10, 13, 23, 37, 38, 45, 47, 54, 56, 60];
const fixtures = levels.map((level, index) => {
  const base = campaignDeals[level - 1];
  const deal = selectCampaignDeal(profileAt(base), base);
  let save = profileAt(deal, 'cozy-art-' + level);
  save.platform!.completedCampaign = Array.from({ length: 150 }, (_, i) => campaignId(i + 1));
  save.attempt.issuance = campaignIssuance(save, base, deal);
  save.settings.cozyCosmetic = cozyCosmetics[index % cozyCosmetics.length].id;
  save.dailyReminder = { enabled: false, time: '19:00', invited: true, entryAnswered: true };
  const category = (cozyTopics[level] ?? heritageThemes[level])!.category;
  const themed = Object.values(deal.cards).filter(card => card.category === category && !card.leader);
  assert(themed.length, `Theme at L${level} in ${deal.id}`);
  let id = visibleThemedCard(save, deal, category);
  for (const action of deal.winningPath) {
    if (id) break;
    const result = dispatch(save, action, deal);
    if (!result.accepted || result.next.attempt.board.phase !== 'playing') break;
    save = result.next;
    id = visibleThemedCard(save, deal, category);
  }
  assert(id, `A reachable themed card at L${level}`);
  const artwork = cardArtwork(deal.cards[id], deal) ?? themedSubjectArt(deal.cards[id])!;
  const assets = themed.map(card => ({ id: card.id, text: card.text, path: themedSubjectArt(card)! }));
  return { level, deal, save, id, category, artwork, assets };
});
mkdirSync('.recording/issue273', { recursive: true });
writeFileSync('.recording/issue273/card-fixtures.json', JSON.stringify(fixtures) + '\n');
