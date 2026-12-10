import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { campaignDeals, campaignIssuance, findDeal, selectCampaignDeal, selectRetryLayout, isCurrentCampaignDeal } from '../../src/content/campaign';
import { extensionEntries } from '../../src/content/campaign1000';
import { EXTENSION_PROFILES } from '../../src/content/campaign1000-codec';
import { CAMPAIGN_LENGTH, campaignId, completedLevels, unlockedLevel } from '../../src/domain/progression';
import { applyBoard, assertBoard, dispatch, freshSave } from '../../src/domain/engine';
import { campaignReserve } from '../../src/domain/campaign-reserve';
import { startCampaignDirector } from '../../src/domain/campaign-director';
import { beginDeal } from '../../src/domain/campaign';
import { switchMode } from '../../src/domain/sessions';
import { dailyForCurriculum } from '../../src/content/daily';
import { platformState } from '../../src/domain/services';
import { decodeSave } from '../../src/platform/storage';
import { serializeSave } from '../../src/platform/save-undo';
import { playerActionAllowed } from '../../src/domain/player-actions';
import type { Save } from '../../src/domain/types';
import { advanceRules4 } from './hitapps-rules4-oracle';
const hash = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
assert.equal(CAMPAIGN_LENGTH, 1000); assert.equal(campaignDeals.length, 1000);
const manifest = JSON.parse(readFileSync('src/content/campaign1000-data/manifest.json', 'utf8'));
assert.equal(manifest.shards.length, 40);
for (const file of manifest.shards) assert.equal(createHash('sha256').update(readFileSync('src/content/campaign1000-data/' + file.name)).digest('hex'), file.sha256);
const seen = new Set<string>(), layouts = new Set<string>(); let actions = 0, certificates = 0;
const from = Number(process.argv[2] ?? 201), through = Number(process.argv[3] ?? 1000);
assert(Number.isInteger(from) && Number.isInteger(through) && from >= 201 && through <= 1000 && from <= through);
for (let level = from; level <= through; level++) {
  const target = campaignDeals[level - 1]; assert.equal(target.campaignLevel, level);
  const entries = extensionEntries(level); assert.equal(entries.length, 9);
  for (const e of entries) {
    const d = e.deal; assert(!seen.has(d.id)); seen.add(d.id);
    assert.equal(findDeal(d.id)?.id, d.id); assert(isCurrentCampaignDeal(d.id, target));
    assert.equal(hash(d.initial), e.proof[2]); assert.equal(hash(d.winningPath), e.proof[3]); assert.equal(hash(d.cards), e.populationHash);
    assert.equal(e.proof[1], campaignReserve(e.cost, d.difficultyTier!, e.profile));
    assertBoard(d.initial, d); let b = d.initial; const trace: string[] = [];
    for (const cmd of d.winningPath) {
      assert(playerActionAllowed(b, d, cmd), `Action not available: ${d.id}`);
      const step = applyBoard(b, cmd, d), independent = advanceRules4(b, cmd, d);
      assert(typeof step !== 'string' && independent && isDeepStrictEqual(step.board, independent), `Oracle mismatch ${d.id}`);
      b = step.board; trace.push(hash(b)); actions++;
    }
    assert.equal(b.phase, 'won'); assert.equal(b.movesLeft, e.proof[1]); assert.equal(hash(trace), e.proof[4]); certificates++;
    if (e.profile === 'standard') { assert(!layouts.has(e.structuralHash)); layouts.add(e.structuralHash); }
  }
  const save = freshSave(campaignDeals[0], `extension-qa-${level}`);
  platformState(save).completedCampaign = Array.from({ length: level - 1 }, (_, i) => campaignId(i + 1));
  assert.equal(unlockedLevel(save), level);
  for (const profile of EXTENSION_PROFILES) {
    save.campaignDirector = { ...startCampaignDirector(), profile };
    const d = selectCampaignDeal(save, target); assert.equal(d.campaignProfile, profile);
    const p = campaignIssuance(save, target, d); assert(p?.seed && p.effectiveBudget === d.initial.movesLeft && p.dealId === d.id);
  }
  if (level % 20 === 0) console.log('Verified extension through L' + level, certificates, actions);
}
function boundary(level: number) {
  let save: Save = freshSave(campaignDeals[0], 'boundary-' + level);
  platformState(save).completedCampaign = Array.from({ length: level - 1 }, (_, i) => campaignId(i + 1));
  const base = campaignDeals[level - 1], deal = selectCampaignDeal(save, base);
  const previous = save.attempt;
  beginDeal(save, deal, 'level-' + level);
  save.attempt.issuance = campaignIssuance(save, base, deal, previous);
  const first = dispatch(save, deal.winningPath[0], deal); assert(first.accepted); save = first.next;
  assert(save.attempt.undo.length > 0);
  const daily = dailyForCurriculum('2026-12-10', level - 1);
  const board = hash(save.attempt.board), undo = hash(save.attempt.undo), wallet = save.profile.coins;
  switchMode(save, 'daily', daily, 'daily-' + level);
  save = decodeSave(serializeSave(save), findDeal, false);
  switchMode(save, 'campaign', deal, 'restore-' + level);
  assert.equal(hash(save.attempt.board), board); assert.equal(hash(save.attempt.undo), undo); assert.equal(save.profile.coins, wallet);
  const exhausted = structuredClone(save); exhausted.attempt.board.phase = 'exhausted'; exhausted.attempt.board.movesLeft = 0;
  exhausted.attempt.director = { restarts: 1, previousLosses: 1, exhausted: true };
  const retry = selectRetryLayout(exhausted, base, deal); assert(retry && retry.campaignProfile === 'support'); assert.notEqual(retry.id, deal.id);
  save.attempt.board = structuredClone(deal.initial); save.attempt.undo = [];
  for (const cmd of deal.winningPath.slice(0, -1)) { const step = applyBoard(save.attempt.board, cmd, deal); assert(typeof step !== 'string'); save.attempt.board = step.board; }
  const win = dispatch(save, deal.winningPath.at(-1)!, deal); assert(win.accepted); save = win.next;
  assert.equal(completedLevels(save), level); assert.equal(unlockedLevel(save), Math.min(level + 1, 1000));
  assert.equal(save.platform?.completedCampaign.filter(id => id === campaignId(level)).length, 1);
}
if (from === 201) { boundary(201); boundary(999); boundary(1000); }
assert.equal(certificates, (through - from + 1) * 9);
mkdirSync('.recording/campaign1000', { recursive: true });
const summary = { from, through, certificates, geometries: layouts.size, actions, boundaries: from === 201 ? [201, 999, 1000] : [], status: 'PASS' };
writeFileSync(`.recording/campaign1000/verify-${from}-${through}.json`, JSON.stringify(summary, null, 2));
console.log(summary);
