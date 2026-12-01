import assert from 'node:assert/strict';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { archivedCampaignCore, campaignDeals, campaignIssuance, findDeal, savedDealDefinitions, selectCampaignDeal } from '../../src/content/campaign';
import { DAILY_CALENDAR } from '../../src/config/campaign-meta';
import { dailyForDay, dailyPool, findDaily } from '../../src/content/daily';
import { earlyTopicsDeal, earlyTopicsPlan, earlyTopicsSourceId } from '../../src/content/early-topics260';
import { heritageDeal, heritageThemes } from '../../src/content/heritage';
import { playtestLatestCore } from '../../src/content/campaign-playtest';
import { release255Core } from '../../src/content/release255';
import { dispatch, freshSave } from '../../src/domain/engine';
import { campaignId } from '../../src/domain/progression';
import { playerActionAllowed } from '../../src/domain/player-actions';
import { puzzleHalf } from '../../src/domain/puzzle-pairs';
import type { Card, Deal, Save } from '../../src/domain/types';
import { cardArtwork, subjectIllustration } from '../../src/game/art';
import { decodeSave } from '../../src/platform/storage';
import { authoringHash } from '../content/hitapps-authoring';
import { independentStep } from './playtest246-policy';

const author = process.argv.includes('--author');
const normalized = (text: string) => text.trim().toLowerCase().replaceAll('ё', 'е');
const aliases: Record<string, string> = {
  'heritage-folk-instruments': 'music', 'heritage-tea-sweets': 'sweets',
  'heritage-russian-bath': 'bath', weeks: 'workdays',
};
const family = (id: string) => aliases[id] ?? id;
const protectedLevels = new Set([1, 2, 3, 4, 5, 8, 17, 18, 19, 24, 26, 27, 28]);
const definitions = new Map<string, Deal>();
const registry = new Set<string>();
const hashes: Record<string, string> = {};
let certified = 0;

function presentation(deal: Deal) {
  const groups = new Map<string, Card[]>();
  for (const card of Object.values(deal.cards)) {
    const art = cardArtwork(card, deal);
    if (art && !registry.has(art)) {
      assert(existsSync('public/' + art), deal.id + ' missing ' + art);
      registry.add(art);
    }
    if (card.leader || puzzleHalf(deal, card.id)) continue;
    const cards = groups.get(card.category) ?? [];
    cards.push(card);
    groups.set(card.category, cards);
  }
  return [...groups].map(([id, cards]) => {
    const pictures = cards.map(card => cardArtwork(card, deal));
    assert(pictures.every(Boolean) || pictures.every(image => !image), deal.id + ' mixed ' + id);
    if (pictures[0]) {
      assert.deepEqual(pictures, cards.map(subjectIllustration), deal.id + ' wrong semantic picture in ' + id);
      assert.equal(new Set(pictures).size, pictures.length, deal.id + ' reused semantic picture in ' + id);
    }
    const label = Object.values(deal.cards).find(card => card.leader && card.category === id)?.text ?? id;
    return { id, label, mode: pictures[0] ? 'PICTURES' : 'WORDS', members: cards.map(card => card.text) };
  });
}

function replay(deal: Deal) {
  let board = deal.initial;
  let cost = 0;
  for (const command of deal.winningPath) {
    assert(playerActionAllowed(board, deal, command), deal.id + ' player policy at ' + cost);
    const result = independentStep(board, command, deal);
    assert.equal(result.consumedMoves, 1, deal.id);
    cost++;
    board = result.board;
  }
  assert.equal(board.phase, 'won', deal.id);
  return { cost, remaining: board.movesLeft };
}

for (const level of Object.keys(earlyTopicsPlan).map(Number)) {
  for (const { deal: original } of release255Core(level, archivedCampaignCore(level)).byId.values()) {
    if (original.campaignLevel !== level) continue;
    const source = heritageThemes[level] ? heritageDeal(original) : original;
    const revised = earlyTopicsDeal(source);
    assert.notEqual(revised.id, source.id);
    assert.deepEqual(source.initial, revised.initial);
    assert.deepEqual(source.winningPath, revised.winningPath);
    assert.deepEqual(source.issuance255, revised.issuance255);
    const sourceArt = presentation(source);
    const revisedArt = presentation(revised);
    for (const [old, replacement] of Object.entries(earlyTopicsPlan[level]!)) {
      assert.equal(revisedArt.find(group => group.id === replacement)?.mode, sourceArt.find(group => group.id === old)?.mode,
        revised.id + ' replacement picture mode for ' + old);
    }
    const names = Object.values(revised.cards).filter(card => !puzzleHalf(revised, card.id)).map(card => normalized(card.text));
    const previousNames = Object.values(source.cards).filter(card => !puzzleHalf(source, card.id)).map(card => normalized(card.text));
    assert(names.length - new Set(names).size <= previousNames.length - new Set(previousNames).size, revised.id + ' introduced duplicate words');
    assert.deepEqual(replay(revised), replay(source));
    const hash = authoringHash([revised.initial, revised.cards, revised.hitapps]);
    hashes[revised.id] = hash;
    definitions.set(source.id, source);
    definitions.set(revised.id, revised);
    certified++;

    if (author) continue;
    assert.deepEqual(findDeal(revised.id), revised);
    assert.deepEqual(findDeal(source.id), source);
    for (const deal of [source, revised]) {
      const save = freshSave(deal, 'q260-resume');
      save.attempt.issuance = campaignIssuance(save, campaignDeals[level - 1], deal);
      if (deal === revised) assert.equal(save.attempt.issuance?.seed?.boardHash, hash);
      const moved = dispatch(save, deal.winningPath[0], deal);
      assert(moved.accepted, deal.id);
      const restored = decodeSave(JSON.stringify(moved.next), findDeal);
      assert.deepEqual(restored.attempt, moved.next.attempt);
      const undo = dispatch(restored, { type: 'undo' }, deal);
      assert(undo.accepted, deal.id);
      assert.deepEqual(undo.next.attempt.board, deal.initial);
    }
  }
}

if (author) {
  writeFileSync('src/content/early-topics260-certificates.json', JSON.stringify(hashes, null, 2) + '\n');
} else {
  for (const deal of [...savedDealDefinitions(), ...dailyPool]) definitions.set(deal.id, deal);
  const firstDay = Date.parse(DAILY_CALENDAR.first + 'T00:00:00Z');
  for (let index = 0; index < DAILY_CALENDAR.count; index++) {
    const day = new Date(firstDay + index * 86400000).toISOString().slice(0, 10);
    const daily = dailyForDay(day);
    definitions.set(daily.id, daily);
    for (const version of [1, 2, 3, 4]) {
      const archived = findDaily('daily-v' + version + '-' + day);
      if (archived) definitions.set(archived.id, archived);
    }
  }
  for (let level = 1; level <= 200; level++) {
    const bank = archivedCampaignCore(level);
    if (level === 1 || level > 80) for (const row of bank.byId.values()) definitions.set(row.deal.id, row.deal);
    if (level < 6) continue;
    for (const row of release255Core(level, bank).byId.values()) {
      definitions.set(row.deal.id, row.deal);
      const heritage = heritageDeal(row.deal);
      definitions.set(heritage.id, heritage);
    }
    if (level > 101) continue;
    for (const profile of ['azur21-v1', 'hybrid21-v1'] as const)
      for (const reserve of [15, 25] as const)
        for (const row of playtestLatestCore(level, profile, reserve)?.byId.values() ?? [])
          definitions.set(row.deal.id, row.deal);
  }
  const distribution = { PICTURES: 0, WORDS: 0 };
  for (const deal of definitions.values()) for (const theme of presentation(deal))
    distribution[theme.mode as keyof typeof distribution]++;
  const opening = [];
  const history: Set<string>[] = [];
  for (let level = 1; level <= 30; level++) {
    const base = campaignDeals[level - 1], save = freshSave(base, 'q260-opening-' + level);
    save.platform = { receipts: [], continueCredits: 0, continuedAttempts: [], winsSinceInterstitial: 0, lastFullscreenAt: 0,
      completedCampaign: Array.from({ length: level - 1 }, (_, index) => campaignId(index + 1)) };
    const deal = selectCampaignDeal(save, base);
    const current = presentation(deal), prior = findDeal(earlyTopicsSourceId(deal.id))!;
    const recent = new Set(history.slice(-3).flatMap(levelThemes => [...levelThemes]));
    const repeated = current.filter(theme => recent.has(family(theme.id)));
    if (!protectedLevels.has(level)) assert.deepEqual(repeated, [], 'avoidable repeated themes on L' + level);
    history.push(new Set(current.map(theme => family(theme.id))));
    opening.push({ level, protected: protectedLevels.has(level), prior: presentation(prior), current, repeated });
  }
  mkdirSync('.recording/issue260', { recursive: true });
  writeFileSync('.recording/issue260/topics-and-art.json', JSON.stringify({
    certified, definitions: definitions.size, distribution, artworkFiles: registry.size, opening,
  }, null, 2));
  const visual = Object.fromEntries([5, 6, 81].map(level => {
    const base = campaignDeals[level - 1], id = 'q260-browser-' + level;
    const progress = { receipts: [], continueCredits: 0, continuedAttempts: [], winsSinceInterstitial: 0, lastFullscreenAt: 0,
      completedCampaign: Array.from({ length: level - 1 }, (_, index) => campaignId(index + 1)) };
    const deal = selectCampaignDeal({ ...freshSave(base, id), platform: progress }, base);
    const save = { ...freshSave(deal, id), platform: progress };
    save.attempt.issuance = campaignIssuance(save, base, deal);
    save.settings.reducedMotion = true;
    save.campaign?.tutorials.push('intro:bonus-tableau', 'intro:bonus-foundation', 'learn:ordered',
      'intro:ordered', 'hint-demo', 'undo-used', 'learn:keys', 'learn:frozen', 'learn:bound', 'learn:picture');
    return [level, { deal, save }];
  }));
  let victory: Save = structuredClone(visual[6].save);
  victory.profile.coins = 999_999_999;
  for (const command of visual[6].deal.winningPath) {
    const next = dispatch(victory, command, visual[6].deal);
    assert(next.accepted);
    victory = next.next;
  }
  writeFileSync('.recording/issue260/browser-fixtures.json', JSON.stringify({ visual, victory }));
  console.log('Presentation audit', definitions.size, distribution);
}
console.log('Q14 independently replayed', certified, 'versioned definitions');
