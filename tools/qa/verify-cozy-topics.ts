import assert from 'node:assert/strict';
import { existsSync, writeFileSync } from 'node:fs';
import { archivedCampaignCore, campaignDeals, campaignIssuance, findDeal, selectCampaignDeal } from '../../src/content/campaign';
import { cozyTopicDeal, cozyTopicSourceId, cozyTopics, isCozyTopicDeal } from '../../src/content/cozy-topics';
import { release267Core } from '../../src/content/release255';
import { dispatch, freshSave } from '../../src/domain/engine';
import { campaignId } from '../../src/domain/progression';
import { playerActionAllowed } from '../../src/domain/player-actions';
import type { Deal } from '../../src/domain/types';
import { themedSubjectArt } from '../../src/game/art';
import { decodeSave } from '../../src/platform/storage';
import { profileAt } from '../../tests/fixtures/functional-audit-225';
import { independentStep } from './playtest246-policy';
import { authoringHash } from '../content/hitapps-authoring';

function replay(deal: Deal) {
  let board = deal.initial;
  for (const command of deal.winningPath) {
    assert(playerActionAllowed(board, deal, command), deal.id);
    const applied = independentStep(board, command, deal);
    assert.equal(applied.consumedMoves, 1, deal.id);
    board = applied.board;
  }
  assert.equal(board.phase, 'won', deal.id);
  return board.movesLeft;
}

const author = process.argv.includes('--author');
const hashes: Record<string, string> = {};
const levels = [];
for (const key of Object.keys(cozyTopics)) {
  const level = Number(key);
  const bank = release267Core(level, archivedCampaignCore(level));
  const entries = [...bank.byId.values()].filter(row => row.deal.id.endsWith('-m1'));
  assert(entries.length > 0);
  for (const { deal: original } of entries) {
    const deal = cozyTopicDeal(original);
    assert(isCozyTopicDeal(deal.id));
    assert.equal(cozyTopicSourceId(deal.id), original.id);
    assert.deepEqual(deal.winningPath, original.winningPath);
    assert.deepEqual(deal.initial.movesLeft, original.initial.movesLeft);
    assert.deepEqual(deal.issuance255, original.issuance255);
    assert.equal(replay(deal), replay(original));
    hashes[deal.id] = authoringHash([deal.initial, deal.cards, deal.hitapps]);
    if (author) continue;
    assert.equal(findDeal(deal.id)?.id, deal.id);
    for (const card of Object.values(deal.cards).filter(card => !card.leader && card.category.startsWith('cozy-'))) {
      const asset = themedSubjectArt(card);
      assert(asset && existsSync('public/' + asset), card.text);
    }
    for (const candidate of [original, deal]) {
      const base = campaignDeals[level - 1];
      const save = profileAt(candidate, 'cozy-test-' + level);
      save.profile.undos = 1;
      save.attempt.issuance = campaignIssuance(save, base, candidate);
      if (candidate === deal) assert.equal(save.attempt.issuance?.seed?.boardHash, hashes[candidate.id]);
      const result = dispatch(save, candidate.winningPath[0], candidate);
      assert(result.accepted);
      const restored = decodeSave(JSON.stringify(result.next), findDeal);
      assert.deepEqual(restored.attempt, result.next.attempt);
      const undo = dispatch(restored, { type: 'undo' }, candidate);
      assert(undo.accepted, candidate.id + ": " + undo.reason);
      assert.deepEqual(undo.next.attempt.board, candidate.initial);
    }
  }
  if (!author) {
    const base = campaignDeals[level - 1];
    const save = freshSave(base, 'cozy-issue-' + level);
    save.platform = { receipts: [], continueCredits: 0, continuedAttempts: [], winsSinceInterstitial: 0, lastFullscreenAt: 0,
      completedCampaign: Array.from({ length: level - 1 }, (_, i) => campaignId(i + 1)) };
    const selected = selectCampaignDeal(save, base);
    assert(isCozyTopicDeal(selected.id), selected.id);
  }
  levels.push([level, entries.length]);
}
if (author) writeFileSync('src/content/cozy-topic-certificates.json', JSON.stringify(hashes, null, 2) + '\n');
console.log('Cozy topic definitions replayed:', Object.keys(hashes).length, levels);
