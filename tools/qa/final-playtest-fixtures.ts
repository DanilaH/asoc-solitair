import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { campaignDeals, campaignIssuance, selectCampaignDeal } from '../../src/content/campaign';
import { dispatch, freshSave } from '../../src/domain/engine';
import { campaignId } from '../../src/domain/progression';
import type { PlatformState, Save } from '../../src/domain/types';

function state(level: number, phase: 'playing' | 'won' | 'exhausted' = 'playing') {
  const base = campaignDeals[level - 1];
  const id = `final-qa-${level}-${phase}`;
  const platform: PlatformState = { receipts: [], continueCredits: 0, continuedAttempts: [], winsSinceInterstitial: 0, lastFullscreenAt: 0,
    completedCampaign: Array.from({ length: level - 1 }, (_, n) => campaignId(n + 1)) };
  const deal = selectCampaignDeal({ ...freshSave(base, id), platform }, base);
  let save: Save = { ...freshSave(deal, id), platform };
  save.attempt.issuance = campaignIssuance(save, base, deal);
  save.settings.sfx = false;
  if (phase === 'won') for (const action of deal.winningPath) {
    const step = dispatch(save, action, deal);
    assert(step.accepted);
    save = step.next;
  }
  if (phase === 'exhausted') {
    save.attempt.board.phase = 'exhausted';
    save.attempt.board.movesLeft = 0;
  }
  assert.equal(save.attempt.board.phase, phase);
  return { save, deal };
}

const home = Object.fromEntries([1, 2, 5, 6, 7, 10, 22, 100].map(level => [level, state(level).save]));
const cases = { home, ordinary: state(2, 'won').save, interstitial: state(6, 'won').save,
  rewarded: state(7, 'won').save, defeat: state(7, 'exhausted').save };
mkdirSync('.recording/final-playtest', { recursive: true });
writeFileSync('.recording/final-playtest/fixtures.json', JSON.stringify(cases));
