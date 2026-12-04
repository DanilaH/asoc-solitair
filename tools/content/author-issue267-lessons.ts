import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { hitappsR4Difficulty } from '../../src/config/hitapps-r4';
import { metaTemplate, type RecipeFeature } from '../../src/content/campaign-meta-recipes';
import { semanticOrderedTemplate } from '../../src/content/semantic-sequences';
import { campaignCurriculum, CAMPAIGN_CURRICULUM, curriculumRuleUsed, type CurriculumRule } from '../../src/domain/campaign-curriculum';
import { applyBoard } from '../../src/domain/engine';
import { findReferenceRoute } from '../../src/domain/ordinary-search';
import { playerActionAllowed } from '../../src/domain/player-actions';
import type { BoardCommand, Deal } from '../../src/domain/types';
import { hybridLevelPlan } from './campaign-hybrid-plan';
import { featuresFor } from './hitapps-feature-recipes';
import { sourceCardOrder } from './hitapps-source-authoring';
import { runSourceBot } from './hitapps-source-bot';
import { authorSourceCandidate, certifySourceRoute } from './hitapps-source-pipeline';

const recipes: Record<CurriculumRule, RecipeFeature> = {
  keys: 'lock', multiKey: 'lock', ordered: 'ordered', puzzle: 'puzzle', ice: 'ice', bound: 'bound',
  gold: 'gold', magnet: 'magnet', hammer: 'hammer',
};
const budget = 80;
const noRandomSeed = () => { throw Error('An explicit lesson seed is required'); };

function meaningful(deal: Deal, route: readonly BoardCommand[], rule: CurriculumRule) {
  let board = deal.initial;
  for (const [index, action] of route.entries()) {
    if (!playerActionAllowed(board, deal, action)) return;
    const step = applyBoard(board, action, deal);
    if (typeof step === 'string') return;
    if (step.events.some(event => curriculumRuleUsed(rule, board, event))) return index + 1;
    board = step.board;
  }
}

function author(level: number, rule: CurriculumRule, teaching: boolean) {
  const feature = recipes[rule];
  const base = metaTemplate({ topics: Array.from({ length: teaching ? 5 : 8 }, (_, i) => (level + 7 * i) % 53),
    size: teaching ? 3 : 4, columns: 4, slots: 4, budget, difficulty: 'normal' }, `draft-lesson-${feature}-${level}`, level);
  const template = feature === 'ordered' ? semanticOrderedTemplate(base, level % 2) : base;
  const failed: Record<string, number> = {};
  for (let offset = 1; offset <= 18; offset++) {
    const seed = 26700000 + level * 100 + offset;
    const features = featuresFor(template, { feature, budget }, seed);
    if (rule === 'multiKey' && features?.lockers) {
      const atTop = (column: number) => ({ column, position: template.initial.tableau[column].length - 1, amount: 1 });
      const [pair] = features.lockers.data;
      features.lockers = { ...features.lockers, data: [{ ...pair, keys: [atTop(2), atTop(3)], required: 2 }] };
    }
    if (!features) { failed.pattern = (failed.pattern ?? 0) + 1; continue; }
    const result = authorSourceCandidate(template, {
      input: { version: 'hitapps-input-v2', layout: 'random', stable: true,
        levelPenalty: 0, cardOrder: sourceCardOrder(template), features },
      difficulty: hitappsR4Difficulty, historyPenalty: 0, previousLosses: 0,
      strategy: { name: 'None' }, seeds: [seed], drawSeed: noRandomSeed,
      findWitness(deal) {
        const accept = (board: Deal['initial'], action: BoardCommand) => playerActionAllowed(board, deal, action);
        const bot = runSourceBot(deal, 'Priority', 200, accept);
        const route = bot.status === 'WON' ? bot.path : findReferenceRoute(deal, deal.initial, 300, true,
          performance.now() + 600, 'verified-specials', undefined, accept).path;
        const used = route && meaningful(deal, route, rule);
        return used && (!teaching || used <= 14) ? route : undefined;
      },
    });
    if (result.status !== 'CERTIFIED' || result.manifest.receipt.failedMask) {
      failed[result.status] = (failed[result.status] ?? 0) + 1;
      continue;
    }
    const { deal, manifest } = result;
    const focus = meaningful(deal, deal.winningPath, rule);
    assert(focus);
    const next: Deal = { ...deal,
      ...(teaching ? { curriculumLesson: { rule, focusIndex: focus - 1 } } : {}), curriculum: CAMPAIGN_CURRICULUM, id: deal.id + '-lesson-draft-r1',
      plannedReserve: 12, initial: { ...deal.initial, movesLeft: manifest.proof.cost + 12 } };
    const proof = certifySourceRoute(next, next.winningPath, 12);
    assert(proof);
    const lessonBeat = meaningful(next, next.winningPath, rule);
    assert(lessonBeat);
    return { level, feature, teaching, status: 'CERTIFIED_DRAFT', seed, lessonBeat, proof, failed, deal: next };
  }
  return { level, feature, teaching, status: 'UNKNOWN', failed };
}

const assignments = Array.from({ length: 200 }, (_, index) => hybridLevelPlan(index + 1));
const drafts = campaignCurriculum.flatMap(step => {
  if (!Object.hasOwn(recipes, step.feature)) return [];
  const rule = step.feature as CurriculumRule;
  const practice = assignments.filter(level => level.practice.includes(step.feature));
  return [author(step.level, rule, true), ...practice.map(level => author(level.level, rule, false))];
});
const output = process.argv[2];
assert(output);
writeFileSync(output, JSON.stringify({ status: 'engineering-drafts', drafts }) + '\n');
for (const { level, feature, teaching, status } of drafts) console.log(level, feature, teaching ? 'lesson' : 'practice', status);
