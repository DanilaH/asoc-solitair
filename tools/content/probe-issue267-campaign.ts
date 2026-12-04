import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { cardsFor, topics, type TopicId } from '../../src/content/topics';
import { applyBoard, boardKey, legalCommands, sourceCards } from '../../src/domain/engine';
import { campaignReserve, type CampaignDifficultyProfile } from '../../src/domain/campaign-reserve';
import { findContinue } from '../../src/domain/continuation';
import { findReferenceRoute } from '../../src/domain/ordinary-search';
import { playerActionAllowed } from '../../src/domain/player-actions';
import type { BoardCommand, Deal, DifficultyTier } from '../../src/domain/types';
import { emptyFeatures, prepareSourceInput, sourceCardOrder } from './hitapps-source-authoring';
import { runSourceBot } from './hitapps-source-bot';
import { EmbeddedRandom } from './plain-dealer';
import { certifySourceRoute } from './hitapps-source-pipeline';
import { hybridLevelPlan } from './campaign-hybrid-plan';
import { issue267Rows } from '../../src/content/issue267-bank/index';

interface Shape {
  id: string;
  level: number;
  depths: readonly number[];
  total: number;
  slots: number;
  tier: DifficultyTier;
}

const controls: readonly Shape[] = [
  { id: 'early-long-11', level: 11, depths: [4, 5, 5, 6], total: 64, slots: 3, tier: 'normal' },
  { id: 'early-long-14', level: 14, depths: [5, 5, 6, 7], total: 72, slots: 4, tier: 'hard' },
  { id: 'early-80-control', level: 17, depths: [4, 5, 5, 6, 6], total: 80, slots: 4, tier: 'normal' },
  { id: 'early-xl-120', level: 17, depths: [6, 7, 8, 9, 10], total: 120, slots: 4, tier: 'normal' },
  { id: 'early-xl-120-pressure', level: 21, depths: [6, 7, 8, 9, 10], total: 120, slots: 4, tier: 'hard' },
  { id: 'late-long-75', level: 75, depths: [5, 6, 7, 8, 9], total: 96, slots: 4, tier: 'hard' },
  { id: 'late-xl-110', level: 110, depths: [6, 7, 8, 9, 10], total: 120, slots: 4, tier: 'normal' },
  { id: 'late-xl-151', level: 151, depths: [6, 7, 8, 9, 10], total: 120, slots: 4, tier: 'hard' },
  { id: 'late-long-190', level: 190, depths: [5, 6, 7, 8, 9], total: 96, slots: 4, tier: 'normal' },
  { id: 'xxl-140', level: 21, depths: [8, 9, 10, 11, 12], total: 140, slots: 4, tier: 'hard' },
  { id: 'stress-160', level: 21, depths: [10, 11, 12, 13, 14], total: 160, slots: 5, tier: 'hard' },
];

const wave = process.argv.includes('--wave');
const admittedLevels = new Set((issue267Rows as readonly { deal: Deal }[]).map(row => row.deal.campaignLevel));
const sizes = !wave ? controls : Array.from({ length: 178 }, (_, index) => hybridLevelPlan(index + 23)).flatMap(plan => {
  if (admittedLevels.has(plan.level) || plan.goal || plan.practice.length || plan.donor || plan.total[1] < 90) return [];
  const xl = plan.total[1] >= 120;
  const shape: Shape = {
    id: `wave-${plan.level}`, level: plan.level, depths: xl ? [6, 7, 8, 9, 10] : [5, 6, 7, 8, 9],
    total: xl ? 120 : 96, slots: 4, tier: plan.archetype === 'long-pressure' ? 'hard' : 'normal',
  };
  return [shape];
});

const profiles: CampaignDifficultyProfile[] = ['standard', 'support', 'challenge'];
const topicIds = Object.keys(topics) as TopicId[];
const attemptsPerShape = 6;
const provisionalBudget = 480;

function templateFor(shape: Shape, offset: number): Deal {
  const groupCount = Math.ceil(shape.total / 6), smallerGroups = groupCount * 6 - shape.total;
  const selections = Array.from({ length: groupCount }, (_, index) => ({
    id: topicIds[(offset * 7 + shape.level + index) % topicIds.length],
    count: index < smallerGroups ? 4 : 5,
  }));
  const cards = cardsFor(selections);
  const stock = Object.keys(cards);
  assert.equal(stock.length, shape.total);
  const tableau = shape.depths.map(depth => stock.splice(0, depth));
  return { id: 'probe-' + shape.id, version: 1, title: 'Ассоциации', cards, winningPath: [],
    editorialStatus: 'issue267-offline-probe', campaignLevel: shape.level, difficultyTier: shape.tier,
    initial: { rulesVersion: 3, phase: 'playing', tableau, stock, collected: [], waste: [], foundations: Array.from({ length: shape.slots }, () => []),
      faceUp: tableau.map(pile => pile.at(-1)!), movesLeft: provisionalBudget } };
}

/** A constructive control. Mix each theme across table and stock, preserving a known
 * top-to-bottom dependency order. This establishes size feasibility independently of seed yield. */
function structuredControl(template: Deal, depths: readonly number[], stream = sourceCardOrder(template)): Deal {
  const tableau = depths.map(() => [] as string[]), stock: string[] = [];
  let next = 0;
  for (const [index, id] of stream.entries()) {
    const column = depths.findIndex((depth, col) => tableau[col].length < depth);
    if (column === -1 || index % 3 !== 1 && stream.length - index > depths.reduce<number>(
      (sum, depth, col) => sum + depth - tableau[col].length, 0)) {
      stock.push(id);
    } else {
      for (let offset = 0; offset < depths.length; offset++) {
        const candidate = (next + offset) % depths.length;
        if (tableau[candidate].length >= depths[candidate]) continue;
        tableau[candidate].unshift(id);
        next = (candidate + 1) % depths.length;
        break;
      }
    }
  }
  return { ...template, initial: { ...template.initial, tableau, stock, faceUp: tableau.map(pile => pile.at(-1)!) } };
}

function interleaveTopics(template: Deal, window: number, seed: number) {
  const cards = Object.values(template.cards);
  const byTopic = cards.filter(card => card.leader).map(leader => ({
    leader: leader.id, words: cards.filter(card => card.category === leader.id && !card.leader).map(card => card.id),
  }));
  const rng = new EmbeddedRandom(seed);
  const arranged: string[] = [];
  for (let offset = 0; offset < byTopic.length; offset += window) {
    const group = byTopic.slice(offset, offset + window);
    for (let i = group.length - 1; i > 0; i--) {
      const j = rng.next(i + 1);
      [group[i], group[j]] = [group[j], group[i]];
    }
    const pending: string[] = [];
    for (const theme of group) {
      arranged.push(theme.leader);
      if (theme.words.length) arranged.push(theme.words.shift()!);
      pending.push(...theme.words);
    }
    for (let i = pending.length - 1; i > 0; i--) {
      const j = rng.next(i + 1);
      [pending[i], pending[j]] = [pending[j], pending[i]];
    }
    arranged.push(...pending);
  }
  return arranged;
}

function structuredWitness(deal: Deal): BoardCommand[] | undefined {
  const themes = Object.values(deal.cards).filter(card => card.leader).map(card => card.category);
  let board = deal.initial;
  const path: BoardCommand[] = [];
  for (const theme of themes) {
    while (!board.collected.includes(theme)) {
      const home = legalCommands(board, deal).find(action => action.type === 'transfer' && action.to.kind === 'foundation' &&
        sourceCards(board, action.from, deal, action.root).some(id => deal.cards[id].category === theme));
      const action = home ?? (board.stock.length ? { type: 'draw' as const } : undefined);
      if (!action) return;
      const step = applyBoard(board, action, deal);
      if (typeof step === 'string') return;
      path.push(action);
      board = step.board;
    }
  }
  return board.phase === 'won' ? path : undefined;
}

function measureRoute(deal: Deal, route: readonly BoardCommand[]) {
  let board = deal.initial, drawRun = 0, maxDrawRun = 0, draws = 0, recycle = 0, skippedWaste = 0;
  const collections: number[] = [], reveals: number[] = [];
  const choices = { early: 0, middle: 0, late: 0 };
  for (const [index, action] of route.entries()) {
    const transfers = legalCommands(board, deal).filter(move => move.type === 'transfer');
    if (new Set(transfers.map(move => JSON.stringify([move.from, move.root]))).size > 1) {
      choices[index < route.length / 3 ? 'early' : index < 2 * route.length / 3 ? 'middle' : 'late']++;
    }
    if (action.type === 'draw') {
      draws++;
      maxDrawRun = Math.max(maxDrawRun, ++drawRun);
      if (transfers.some(move => move.from.kind === 'waste')) skippedWaste++;
    } else drawRun = 0;
    if (action.type === 'recycle') recycle++;
    const step = applyBoard(board, action, deal);
    assert(typeof step !== 'string', deal.id + ': ' + step);
    if (step.events.some(event => event.type === 'complete')) collections.push(index + 1);
    if (step.board.tableau.some((pile, column) => pile.some(card =>
      board.tableau[column].includes(card) && !board.faceUp.includes(card) && step.board.faceUp.includes(card)))) {
      reveals.push(index + 1);
    }
    board = step.board;
  }
  return { draws, recycle, maxDrawRun, skippedWaste, collectionSteps: collections, revealSteps: reveals, choices };
}

function choicesAndRecovery(deal: Deal, witness: readonly BoardCommand[], cost: number) {
  const standard = cost + campaignReserve(cost, deal.difficultyTier ?? 'normal', 'standard');
  const exact: Deal = { ...deal, winningPath: [...witness], initial: { ...deal.initial, movesLeft: standard } };
  let board = exact.initial;
  const missedWaste: { index: number; phase: string }[] = [];
  const choices = new Map<string, { phase: string; step: number; action: BoardCommand; visited: number;
    status: 'FOUND' | 'UNKNOWN'; remaining?: number }>();
  for (const [step, action] of witness.entries()) {
    const phase = step < witness.length / 3 ? 'early' : step < 2 * witness.length / 3 ? 'middle' : 'late';
    const advanced = applyBoard(board, action, exact);
    assert(typeof advanced !== 'string' && playerActionAllowed(board, exact, action));
    const legal = legalCommands(board, exact);
    if (!missedWaste.some(item => item.phase === phase) && action.type === 'transfer' &&
        action.from.kind === 'waste' && legal.some(move => move.type === 'draw')) missedWaste.push({ index: step, phase });
    for (const alternative of legal) {
      if (!playerActionAllowed(board, exact, alternative)) continue;
      if (action.type === 'transfer' && alternative.type === 'transfer' && action.to.kind === alternative.to.kind &&
          action.from.kind === alternative.from.kind && action.from.index === alternative.from.index) continue;
      const candidate = applyBoard(board, alternative, exact);
      if (typeof candidate === 'string' || boardKey(candidate.board) === boardKey(advanced.board)) continue;
      const branch = alternative.type === 'transfer' ? alternative.from.kind + '-transfer' : alternative.type;
      const key = phase + ':' + branch;
      if (choices.has(key)) continue;
      const result = findReferenceRoute(exact, candidate.board, 180, true, performance.now() + 350, 'verified-specials',
        undefined, (input, move) => playerActionAllowed(input, exact, move));
      const proof = result.status === 'FOUND' ? certifySourceRoute(exact, [...witness.slice(0, step), alternative, ...result.path]) : undefined;
      if (result.status === 'FOUND') assert(proof);
      choices.set(key, { phase, step, action: alternative, visited: result.visited, status: proof ? 'FOUND' : 'UNKNOWN',
        ...(proof && { remaining: proof.reserve }) });
    }
    board = advanced.board;
  }

  const outcomes = (['Priority', 'Equality'] as const).map(strategy => {
    const behavior = runSourceBot(exact, strategy, 500, (input, move) => playerActionAllowed(input, exact, move));
    let final = exact.initial;
    for (const action of behavior.path) {
      const result = applyBoard(final, action, exact);
      assert(typeof result !== 'string');
      final = result.board;
    }
    const attempt = { id: 'issue267-probe', dealId: exact.id, board: final };
    const recovery = final.phase === 'exhausted' ? findContinue(attempt, exact, 300, performance.now() + 800) : undefined;
    const independent = recovery?.status === 'PROVEN_RECOVERABLE'
      ? certifySourceRoute({ ...exact, initial: { ...final, phase: 'playing', movesLeft: 10 } }, recovery.path)
      : undefined;
    if (recovery?.status === 'PROVEN_RECOVERABLE') assert(independent);
    return { strategy, actualPhase: final.phase, status: behavior.status, spent: behavior.steps,
      remaining: final.movesLeft, recovery: recovery?.status, recoveredReserve: independent?.reserve };
  });
  const mistakes = missedWaste.flatMap(({ index, phase }) => (['standard', 'challenge'] as const).map(profile => {
    const trial: Deal = { ...exact, initial: { ...exact.initial, movesLeft: cost + campaignReserve(cost, deal.difficultyTier!, profile) } };
    let position = trial.initial;
    for (const step of [...witness.slice(0, index), { type: 'draw' as const }]) {
      const result = applyBoard(position, step, trial);
      assert(typeof result !== 'string');
      position = result.board;
    }
    const reaction = runSourceBot({ ...trial, initial: position }, 'Priority', 500,
      (input, move) => playerActionAllowed(input, trial, move));
    for (const action of reaction.path) {
      const result = applyBoard(position, action, trial);
      assert(typeof result !== 'string');
      position = result.board;
    }
    const missed = { id: 'issue267-natural-mistake', dealId: trial.id, board: position };
    const recovery = position.phase === 'exhausted' ? findContinue(missed, trial, 300, performance.now() + 800) : undefined;
    const proof = recovery?.status === 'PROVEN_RECOVERABLE'
      ? certifySourceRoute({ ...trial, initial: { ...position, phase: 'playing', movesLeft: 10 } }, recovery.path)
      : undefined;
    if (recovery?.status === 'PROVEN_RECOVERABLE') assert(proof);
    return { index, phase, profile, budget: trial.initial.movesLeft, afterMistake: position.phase,
      remaining: position.movesLeft, recovery: recovery?.status, recoveredReserve: proof?.reserve };
  }));
  return { choices: [...choices.values()], outcomes, mistakes };
}

const generated: { id: string; status: 'independent-witness'; deal: Deal }[] = [];
const cases = sizes.map((shape, shapeIndex) => {
  let explored = false;
  const attempts = Array.from({ length: wave ? 7 : attemptsPerShape + 1 + (shape.total === 120 ? 3 : 0) }, (_, offset) => {
    const fixture = templateFor(shape, offset);
    const seed = wave ? 2680000 + shape.level * 100 + offset : 2670000 + shapeIndex * 100 + offset;
    const layout = wave ? offset < 2 ? 'random' : 'interleaved'
      : offset === 0 ? 'fixed' : offset <= attemptsPerShape ? 'random' : 'interleaved';
    const template = layout === 'fixed' ? structuredControl(fixture, shape.depths)
      : layout === 'random' ? fixture
        : structuredControl(fixture, shape.depths, interleaveTopics(fixture, wave ? 3 + offset % 3 : offset - attemptsPerShape + 2, seed));
    const input = prepareSourceInput(template, { version: 'hitapps-input-v2', layout: layout === 'random' ? 'random' : 'fixed', stable: true,
      levelPenalty: 0, cardOrder: sourceCardOrder(template), features: emptyFeatures }, provisionalBudget);
    const { deal } = input.prepare(seed, 'None', () => { throw Error('The explicit seed must be used'); }).finish();
    assert.equal(deal.initial.stock.length + deal.initial.tableau.flat().length, shape.total);
    assert.deepEqual(deal.initial.tableau.map(pile => pile.length), shape.depths);
    const routes = (['Priority', 'Equality'] as const).map(strategy => runSourceBot(deal, strategy));
    const preferred = routes.filter(candidate => candidate.status === 'WON').sort((a, b) => a.steps - b.steps)[0];
    const witness = layout === 'fixed' ? structuredWitness(deal) ?? preferred?.path : preferred?.path;
    const labels = new Set<string>(), collisions = new Set<string>();
    for (const card of Object.values(deal.cards)) {
      const normalized = card.text.normalize('NFC').toLocaleLowerCase('ru').replaceAll('ё', 'е').trim();
      if (labels.has(normalized)) collisions.add(normalized);
      labels.add(normalized);
    }
    const control = { seed, layout, id: deal.id, stock: deal.initial.stock.length, tableau: deal.initial.tableau.map(pile => pile.length),
      semanticCollisions: [...collisions],
      bots: routes.map(({ policyId, status, steps }) => ({ policyId, status, steps })) };
    if (!witness) return { ...control, status: 'UNKNOWN' };
    const proof = certifySourceRoute(deal, witness);
    assert(proof, 'The independent oracle must replay every successful candidate');
    const budgetProfiles = profiles.map(profile => {
      const reserve = campaignReserve(proof.cost, shape.tier, profile);
      const budget = proof.cost + reserve;
      const measured = certifySourceRoute({ ...deal, initial: { ...deal.initial, movesLeft: budget } }, witness, reserve);
      assert(measured && measured.reserve === reserve);
      return { profile, budget, reserve, routeHash: measured.routeHash, traceHash: measured.traceHash };
    });
    if (shape.total <= 120 && collisions.size === 0) {
      const standard = budgetProfiles.find(profile => profile.profile === 'standard')!;
      const preview = { ...deal, id: deal.id + '-hybrid-r1-standard', plannedReserve: standard.reserve,
        editorialStatus: 'issue267-independent-witness', winningPath: [...witness],
        initial: { ...deal.initial, movesLeft: standard.budget } };
      generated.push({ id: preview.id, status: 'independent-witness', deal: preview });
    }
    const explore = !explored && (wave ? shape.level % 5 === 0 : layout === 'random');
    if (explore) explored = true;
    return { ...control, status: 'CERTIFIED_ROUTE', cost: proof.cost, budgetProfiles, trace: measureRoute(deal, witness),
      ...(explore && { branching: choicesAndRecovery(deal, witness, proof.cost) }) };
  });
  return { ...shape, stock: shape.total - shape.depths.reduce<number>((sum, depth) => sum + depth, 0), attempts };
});

const output = process.argv[2], authoringOutput = process.argv[3];
if (!output) throw Error('Provide an output JSON path');
writeFileSync(output, JSON.stringify({ revision: wave ? 'issue267-offline-wave-r1' : 'issue267-offline-geometry-r1',
  issuance: 'not-admitted', cases }, null, 2) + '\n');
if (authoringOutput) writeFileSync(authoringOutput, JSON.stringify({ status: 'drafts-for-review', candidates: generated }) + '\n');
for (const shape of cases) {
  console.log(shape.id, shape.stock, 'stock,', shape.attempts.filter(row => row.status === 'CERTIFIED_ROUTE').length,
    '/', shape.attempts.length, 'independently certified routes');
}
