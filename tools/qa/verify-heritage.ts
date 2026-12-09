import assert from 'node:assert/strict';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { archivedCampaignCore, campaignDeals, campaignIssuance, findDeal, selectCampaignDeal } from '../../src/content/campaign';
import { heritageDeal, heritageSourceId, heritageThemes, isHeritageDealId } from '../../src/content/heritage';
import { earlyTopicsSourceId } from '../../src/content/early-topics260';
import { release255Core } from '../../src/content/release255';
import { freshSave, dispatch } from '../../src/domain/engine';
import { independentStep } from './playtest246-policy';
import { campaignId } from '../../src/domain/progression';
import { playerActionAllowed } from '../../src/domain/player-actions';
import { decodeSave } from '../../src/platform/storage';
import { cardReader } from '../../src/game/card-reader';
import { cardArtwork } from '../../src/game/art';
import { authoringHash } from '../content/hitapps-authoring';
import type { Attempt, Card, Deal, Save } from '../../src/domain/types';

const author = process.argv.includes('--author');
const hashes: Record<string, string> = {};
const rows: unknown[] = [];
const screenshots: { level: number; before: Save; after: Save }[] = [];
const visibleImages = new Set<string>();

function normalize(text: string) {
  return text.toLowerCase().replaceAll('ё', 'е');
}

function replay(deal: Deal) {
  let board = deal.initial;
  let cost = 0;
  for (const command of deal.winningPath) {
    assert(playerActionAllowed(board, deal, command), `${deal.id}: command ${cost}`);
    const result = independentStep(board, command, deal);
    assert.equal(result.consumedMoves, 1);
    board = result.board;
    cost += result.consumedMoves;
  }
  assert.equal(board.phase, 'won', deal.id);
  return { cost, remaining: board.movesLeft };
}

for (const [label, theme] of Object.entries(heritageThemes)) {
  assert(theme);
  const level = Number(label);
  const bank = release255Core(level, archivedCampaignCore(level));
  const entries = [...bank.byId.values()];
  assert(entries.length >= 12, `Missing seed/balance coverage for L${level}`);
  for (const { deal: source, penalty, record } of entries) {
    assert.equal(source.campaignLevel, level);
    const deal = heritageDeal(source);
    assert.equal(heritageSourceId(deal.id), source.id);
    assert.deepEqual(findDeal(source.id), source);
    assert.deepEqual(deal.winningPath, source.winningPath);
    assert.deepEqual(deal.initial.movesLeft, source.initial.movesLeft);
    assert.deepEqual(deal.bonusSlots, source.bonusSlots);
    assert.deepEqual(deal.extraHelpers, source.extraHelpers);
    assert.deepEqual(deal.recovery, source.recovery);
    assert.deepEqual(deal.issuance255, source.issuance255);
    assert.deepEqual(deal.initial.hitapps?.spent, source.initial.hitapps?.spent);
    assert.deepEqual(replay(deal), replay(source));

    const otherLabels: Set<string> = new Set(Object.values(source.cards).filter(card => card.category !== theme.source).map(card => normalize(card.text)));
    for (const old of Object.values(source.cards)) {
      if (old.category !== theme.source) {
        assert.deepEqual(deal.cards[old.id], old);
        continue;
      }
      const id: string = theme.category + old.id.slice(theme.source.length);
      const next: Card = deal.cards[id];
      assert(!otherLabels.has(normalize(next.text)), `${deal.id}: label collision for ${next.text}`);
      assert.equal(cardReader(next, deal).title, next.text);
      assert.equal(cardReader(next, deal).description, next.explanation);
      const art = cardArtwork(next, deal);
      if (art) {
        visibleImages.add(art);
        if (!author) assert(existsSync('public/' + art), art);
      }
    }

    hashes[deal.id] = authoringHash([deal.initial, deal.cards, deal.hitapps]);
    const rest = replay(deal);
    rows.push({ level, seed: record.seed, penalty, sourceId: source.id, id: deal.id, budget: deal.initial.movesLeft, ...rest,
      boardHash: hashes[deal.id], routeHash: authoringHash(deal.winningPath) });
    if (author) continue;

    assert.deepEqual(findDeal(deal.id), deal);
    for (const candidate of [source, deal]) {
      const save = freshSave(candidate, `heritage-L${level}`);
      save.attempt.issuance = campaignIssuance(save, campaignDeals[level - 1], candidate);
      if (isHeritageDealId(candidate.id)) assert.equal(save.attempt.issuance?.seed?.boardHash, hashes[candidate.id]);
      const moved = dispatch(save, candidate.winningPath[0], candidate);
      assert(moved.accepted);
      const restored = decodeSave(JSON.stringify(moved.next), findDeal);
      assert.deepEqual(restored.attempt, moved.next.attempt);
      const undone = dispatch(restored, { type: 'undo' }, candidate);
      assert(undone.accepted);
      assert.deepEqual(undone.next.attempt.board, candidate.initial);
    }
  }

  if (author) continue;
  const base = campaignDeals[level - 1];
  const save = freshSave(base, `heritage-entry-L${level}`);
  save.platform = { receipts: [], continueCredits: 0, continuedAttempts: [], winsSinceInterstitial: 0, lastFullscreenAt: 0,
    completedCampaign: Array.from({ length: level - 1 }, (_, index) => campaignId(index + 1)) };
  let selected = selectCampaignDeal(save, base);
  const before = findDeal(heritageSourceId(earlyTopicsSourceId(selected.id)))!;
  screenshots.push({ level, before: screenshotSave(before), after: screenshotSave(selected) });
  const layouts = new Set<string>();
  let previous: Attempt | undefined;
  for (let attempt = 0; attempt < 6; attempt++) {
    assert(isHeritageDealId(selected.id));
    assert(!layouts.has(selected.issuance255!.inputHash), `Repeated unplayed seed on L${level}`);
    layouts.add(selected.issuance255!.inputHash);
    save.attempt = freshSave(selected, `heritage-rotation-${attempt}`).attempt;
    save.attempt.issuance = campaignIssuance(save, base, selected, previous);
    previous = save.attempt;
    selected = selectCampaignDeal(save, base, previous);
  }
}

function screenshotSave(deal: Deal) {
  const level = deal.campaignLevel!;
  const save = freshSave(deal, `heritage-visual-L${level}`);
  save.profile.hints = 3;
  save.profile.undos = 5;
  save.settings.reducedMotion = true;
  save.campaign?.tutorials.push('intro:bonus-tableau', 'intro:bonus-foundation', 'learn:ordered', 'learn:frozen',
    'learn:keys', 'learn:bound', 'learn:picture', 'learn:covered-waste', 'ftue:shuffle-used:r1');
  save.platform = { receipts: [], continueCredits: 0, continuedAttempts: [], winsSinceInterstitial: 0, lastFullscreenAt: 0,
    completedCampaign: Array.from({ length: level - 1 }, (_, index) => campaignId(index + 1)) };
  save.attempt.issuance = campaignIssuance(save, campaignDeals[level - 1], deal);
  return save;
}

if (author) {
  writeFileSync('src/content/heritage-certificates.json', JSON.stringify(hashes, null, 2) + '\n');
} else {
  for (const level of [1, 85]) {
    const bank = release255Core(level, archivedCampaignCore(level));
    const entry = bank.byLevel.get(level)!.find(row => row.penalty === 0)!;
    const save = screenshotSave(bank.byId.get(entry.deal.id + '-m1')?.deal ?? entry.deal);
    screenshots.push({ level, before: save, after: save });
  }
  const level6 = screenshots.find(row => row.level === 6)!;
  const victories = Object.fromEntries((['before', 'after'] as const).map(phase => {
    let save = structuredClone(level6[phase]);
    const deal = findDeal(save.attempt.dealId)!;
    for (const command of deal.winningPath) {
      const moved = dispatch(save, command, deal);
      assert(moved.accepted);
      save = moved.next;
    }
    assert.equal(save.attempt.board.phase, 'won');
    return [phase, save];
  }));
  mkdirSync('.recording/issue257', { recursive: true });
  writeFileSync('.recording/issue257/fixtures.json', JSON.stringify({ screenshots, victories }));
  writeFileSync('.recording/issue257/issuance.json', JSON.stringify({ rows, illustrations: [...visibleImages].sort() }, null, 2) + '\n');
}
console.log(`Heritage: ${rows.length} immutable definitions independently replayed.`, [...visibleImages].sort());
