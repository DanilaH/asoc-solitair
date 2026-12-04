import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { cardsFor, topics, type TopicId } from '../../src/content/topics';
import { applyBoard, legalCommands, sourceCards } from '../../src/domain/engine';
import { campaignReserve, type CampaignDifficultyProfile } from '../../src/domain/campaign-reserve';
import type { BoardCommand, Deal, DifficultyTier } from '../../src/domain/types';
import { emptyFeatures, prepareSourceInput, sourceCardOrder } from './hitapps-source-authoring';
import { runSourceBot } from './hitapps-source-bot';
import { certifySourceRoute } from './hitapps-source-pipeline';

const sizes = [
  { id: 'early-long-11', level: 11, depths: [4, 5, 5, 6], total: 64, slots: 3, tier: 'normal' },
  { id: 'early-long-14', level: 14, depths: [5, 5, 6, 7], total: 72, slots: 4, tier: 'hard' },
  { id: 'early-80-control', level: 17, depths: [4, 5, 5, 6, 6], total: 80, slots: 4, tier: 'normal' },
  { id: 'early-xl-120', level: 17, depths: [6, 7, 8, 9, 10], total: 120, slots: 4, tier: 'normal' },
  { id: 'early-xl-120-pressure', level: 21, depths: [6, 7, 8, 9, 10], total: 120, slots: 4, tier: 'hard' },
  { id: 'xxl-140', level: 21, depths: [8, 9, 10, 11, 12], total: 140, slots: 4, tier: 'hard' },
  { id: 'stress-160', level: 21, depths: [10, 11, 12, 13, 14], total: 160, slots: 5, tier: 'hard' },
] as const satisfies readonly { id: string; level: number; depths: readonly number[]; total: number; slots: number; tier: DifficultyTier }[];

const profiles: CampaignDifficultyProfile[] = ['standard', 'support', 'challenge'];
const topicIds = Object.keys(topics) as TopicId[];
const attemptsPerShape = 6;
const provisionalBudget = 480;

function templateFor(shape: typeof sizes[number], offset: number): Deal {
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
function structuredControl(template: Deal, depths: readonly number[]): Deal {
  const stream = sourceCardOrder(template);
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

const cases = sizes.map((shape, shapeIndex) => {
  const attempts = Array.from({ length: attemptsPerShape + 1 }, (_, offset) => {
    const fixture = templateFor(shape, offset);
    const layout = offset === 0 ? 'fixed' : 'random';
    const template = layout === 'fixed' ? structuredControl(fixture, shape.depths) : fixture;
    const seed = 2670000 + shapeIndex * 100 + offset;
    const input = prepareSourceInput(template, { version: 'hitapps-input-v2', layout, stable: true,
      levelPenalty: 0, cardOrder: sourceCardOrder(template), features: emptyFeatures }, provisionalBudget);
    const { deal } = input.prepare(seed, 'None', () => { throw Error('The explicit seed must be used'); }).finish();
    assert.equal(deal.initial.stock.length + deal.initial.tableau.flat().length, shape.total);
    assert.deepEqual(deal.initial.tableau.map(pile => pile.length), shape.depths);
    const routes = (['Priority', 'Equality'] as const).map(strategy => runSourceBot(deal, strategy));
    const preferred = routes.filter(candidate => candidate.status === 'WON').sort((a, b) => a.steps - b.steps)[0];
    const witness = layout === 'fixed' ? structuredWitness(deal) ?? preferred?.path : preferred?.path;
    const control = { seed, layout, id: deal.id, stock: deal.initial.stock.length, tableau: deal.initial.tableau.map(pile => pile.length),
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
    return { ...control, status: 'CERTIFIED_ROUTE', cost: proof.cost, budgetProfiles, trace: measureRoute(deal, witness) };
  });
  return { ...shape, stock: shape.total - shape.depths.reduce<number>((sum, depth) => sum + depth, 0), attempts };
});

const output = process.argv[2];
if (!output) throw Error('Provide an output JSON path');
writeFileSync(output, JSON.stringify({ revision: 'issue267-offline-geometry-r1', issuance: 'not-admitted', cases }, null, 2) + '\n');
for (const shape of cases) {
  console.log(shape.id, shape.stock, 'stock,', shape.attempts.filter(row => row.status === 'CERTIFIED_ROUTE').length,
    '/', shape.attempts.length, 'independently certified routes');
}
