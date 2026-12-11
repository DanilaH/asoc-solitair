import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { campaignDeals, campaignIssuance, findDeal, selectCampaignDeal, selectRetryLayout, isCurrentCampaignDeal } from '../../src/content/campaign';
import { extensionEntries } from '../../src/content/campaign1000';
import replacement from '../../src/content/campaign1000-data/l604-reselection.json' with { type: 'json' };
import { editorialPopulation, currentExtensionRevision } from '../../src/content/campaign1000-editorial';
import { extensionId, parseExtensionId, EXTENSION_PROFILES } from '../../src/content/campaign1000-codec';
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
const seen = new Set<string>(), layouts = new Set<string>(); let actions = 0, certificates = 0, archivedCertificates = 0, revisedCertificates = 0, revisedLevels = 0, changedCards = 0;
const from = Number(process.argv[2] ?? 201), through = Number(process.argv[3] ?? 1000);
assert(Number.isInteger(from) && Number.isInteger(through) && from >= 201 && through <= 1000 && from <= through);
for (let level = from; level <= through; level++) {
  const target = campaignDeals[level - 1]; assert.equal(target.campaignLevel, level);
  const entries = extensionEntries(level), archives = extensionEntries(level, true); assert.equal(entries.length, 9); assert.equal(archives.length, 9);
  const [oldHash, newHash, changes] = editorialPopulation(level), revision = currentExtensionRevision(level);
  revisedLevels += Number(revision === 'r2'); changedCards += changes;
  assert.equal(target.id, extensionId(level, parseExtensionId(target.id)!.seed, 'standard', revision));
  assert.equal(target.version, findDeal(target.id)?.version);
  const normalized = (s: string) => s.normalize('NFKC').toLocaleLowerCase('ru').replace(/ё/g,'е').trim().replace(/\s+/g,' ');
  for (const e of entries) {
    const d = e.deal; assert(!seen.has(d.id)); seen.add(d.id);
    const reselected = level === replacement.level && e.seed === replacement.seed;
    const originalSeed = reselected ? replacement.retiredSeed : e.seed;
    const archive = archives.find(a => a.seed === originalSeed && a.profile === e.profile)!;
    assert(archive); const old = archive.deal;
    assert.equal(old.id, extensionId(level, originalSeed, e.profile, 'r1'));
    assert.equal(hash(old.cards), oldHash); assert.equal(archive.populationHash, oldHash);
    assert.equal(hash(d.cards), newHash); assert.equal(e.populationHash, newHash);
    assert.equal(d.version, old.version + Number(revision === 'r2') + Number(reselected));
    assert.equal(d.id, extensionId(level, e.seed, e.profile, revision));
    assert.deepEqual(findDeal(old.id), old); assert(isCurrentCampaignDeal(old.id, target));
    assert.equal(hash(old.initial),archive.proof[2]); assert.equal(hash(old.winningPath),archive.proof[3]);
    assert.deepEqual(d.hitapps, old.hitapps);
    if(!reselected){
      assert.deepEqual(e.proof, archive.proof); assert.equal(e.structuralHash, archive.structuralHash);
      assert.equal(e.geometryHash, archive.geometryHash); assert.deepEqual(d.initial, old.initial);
      assert.deepEqual(d.winningPath, old.winningPath);
      const mechanical = (deal: typeof d) => {const {id, version, editorialStatus, cards, ...rest} = deal; return rest;};
      assert.deepEqual(mechanical(d), mechanical(old));
    }else{
      assert.equal(d.initial.stock.length,80);assert.deepEqual(d.initial.tableau.map(p=>p.length),[6,7,8,9,10]);
      assert.equal(d.initial.foundations.length,5);assert.equal(d.difficultyTier,'superhard');
      assert.deepEqual(d.initial.hitapps,old.initial.hitapps);
      const mechanical = (deal: typeof d) => {const {id, version, editorialStatus, cards, initial, winningPath, plannedReserve,...rest} = deal;return rest;};
      assert.deepEqual(mechanical(d), mechanical(old));
      assert.equal(e.structuralHash,replacement.structuralHash);assert.equal(e.geometryHash,replacement.geometryHash);
      const retired = findDeal(extensionId(level, originalSeed,e.profile,'r2'))!;
      assert(retired);assert.deepEqual(retired.initial,old.initial);assert.deepEqual(retired.winningPath,old.winningPath);
      assert.equal(hash(retired.cards),newHash);assert(isCurrentCampaignDeal(retired.id,target));
      assert.equal(findDeal(extensionId(level,replacement.seed,e.profile,'r1')),undefined);
    }
    let delta = 0; const labels = new Map<string,string>();
    assert.deepEqual(Object.keys(d.cards), Object.keys(old.cards));
    for (const [id, card] of Object.entries(d.cards)) {
      const {text, explanation, ...mechanics} = card;
      const {text: oldText, explanation: oldExplanation, ...oldMechanics} = old.cards[id];
      assert.deepEqual(mechanics, oldMechanics);
      delta += Number(text !== oldText || explanation !== oldExplanation);
      const key = normalized(text);
      assert(!labels.has(key) || labels.get(key) === card.category, 'cross-category collision L' + level);
      labels.set(key, card.category);
    }
    assert.equal(delta, changes); archivedCertificates++;
    if(revision === 'r2') revisedCertificates++;
    else assert.strictEqual(d, old);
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
    assert.equal(p.seed.inputHash, newHash); assert.equal(p.baseId, target.id);
    const selectedSeed = parseExtensionId(d.id)!.seed;
    const old = findDeal(extensionId(level, level===replacement.level&&selectedSeed===replacement.seed?replacement.retiredSeed:selectedSeed, profile, 'r1'))!;
    const oldPassport = campaignIssuance(save, target, old); assert(oldPassport?.seed);
    assert.equal(oldPassport.seed.inputHash, oldHash); assert.equal(oldPassport.baseId, extensionId(level,parseExtensionId(target.id)!.seed,'standard','r1'));
  }
  if (level % 20 === 0) console.log('Verified extension through L' + level, certificates, actions);
}
function boundary(level: number, archived = false, forcedId?: string) {
  let save: Save = freshSave(campaignDeals[0], 'boundary-' + level);
  platformState(save).completedCampaign = Array.from({ length: level - 1 }, (_, i) => campaignId(i + 1));
  const base = campaignDeals[level - 1], selected = selectCampaignDeal(save, base);
  const deal = forcedId ? findDeal(forcedId)! : archived ? findDeal(extensionId(level, parseExtensionId(selected.id)!.seed, selected.campaignProfile!, 'r1'))! : selected;
  const previous = save.attempt;
  beginDeal(save, deal, 'level-' + level);
  save.attempt.issuance = campaignIssuance(save, base, deal, previous);
  const first = dispatch(save, deal.winningPath[0], deal); assert(first.accepted); save = first.next;
  assert(save.attempt.undo.length > 0);
  const daily = dailyForCurriculum('2026-12-10', level - 1);
  const board = hash(save.attempt.board), undo = hash(save.attempt.undo), wallet = save.profile.coins, issuance = hash(save.attempt.issuance);
  const restoredActive = decodeSave(serializeSave(save), findDeal, false);
  assert.equal(restoredActive.attempt.dealId, deal.id); assert.equal(hash(restoredActive.attempt.issuance), issuance);
  switchMode(save, 'daily', daily, 'daily-' + level);
  save = decodeSave(serializeSave(save), findDeal, false);
  switchMode(save, 'campaign', deal, 'restore-' + level);
  assert.equal(hash(save.attempt.board), board); assert.equal(hash(save.attempt.undo), undo); assert.equal(save.profile.coins, wallet);
  assert.equal(save.attempt.dealId,deal.id); assert.equal(hash(save.attempt.issuance),issuance);
  const exhausted = structuredClone(save); exhausted.attempt.board.phase = 'exhausted'; exhausted.attempt.board.movesLeft = 0;
  exhausted.attempt.director = { restarts: 1, previousLosses: 1, exhausted: true };
  const retry = selectRetryLayout(exhausted, base, deal); assert(retry && retry.campaignProfile === 'support'); assert.notEqual(retry.id, deal.id); assert.equal(parseExtensionId(retry.id)?.revision, currentExtensionRevision(level));
  if(level===604)assert.notEqual(parseExtensionId(retry.id)?.seed,replacement.retiredSeed);
  save.attempt.board = structuredClone(deal.initial); save.attempt.undo = [];
  for (const cmd of deal.winningPath.slice(0, -1)) { const step = applyBoard(save.attempt.board, cmd, deal); assert(typeof step !== 'string'); save.attempt.board = step.board; }
  const win = dispatch(save, deal.winningPath.at(-1)!, deal); assert(win.accepted); save = win.next;
  assert.equal(completedLevels(save), level); assert.equal(unlockedLevel(save), Math.min(level + 1, 1000));
  assert.equal(save.platform?.completedCampaign.filter(id => id === campaignId(level)).length, 1);
}
if (from === 201) { for (const level of [201,999,1000]) { boundary(level); boundary(level,true); } }
if (from <= 604 && through >= 604) {
  const shapes = new Set<string>();
  for(let level=201;level<=1000;level++)for(const e of extensionEntries(level))if(e.profile==='standard'){
    assert(!shapes.has(e.structuralHash),'duplicate geometry '+e.deal.id);shapes.add(e.structuralHash);
  }
  assert.equal(shapes.size,2400);
  for(const profile of EXTENSION_PROFILES){
    for(const revision of ['r1','r2'] as const) boundary(604,false,extensionId(604,replacement.retiredSeed,profile,revision));
    boundary(604,false,extensionId(604,replacement.seed,profile,'r2'));
  }
}
assert.equal(certificates, (through - from + 1) * 9);
assert.equal(archivedCertificates, certificates); assert.equal(revisedCertificates, revisedLevels * 9);
if (from === 201 && through === 1000) { assert.equal(revisedCertificates,6786); assert.equal(changedCards,32384); }
mkdirSync('.recording/campaign1000', { recursive: true });
const summary = { from, through, certificates, archivedCertificates, revisedCertificates, revisedLevels, changedCards, geometries: layouts.size, actions, boundaries: [...(from === 201 ? [201, 999, 1000] : []),...(from<=604&&through>=604?[604]:[])], status: 'PASS' };
writeFileSync(`.recording/campaign1000/verify-${from}-${through}.json`, JSON.stringify(summary, null, 2));
console.log(summary);
