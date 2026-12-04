import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { hitappsR4Difficulty } from '../../src/config/hitapps-r4';
import { M1 } from '../../src/config/economy';
import { metaTemplate } from '../../src/content/campaign-meta-recipes';
import { applyBoard, legalCommands, sourceCards } from '../../src/domain/engine';
import { findReferenceRoute } from '../../src/domain/ordinary-search';
import { playerActionAllowed } from '../../src/domain/player-actions';
import type { BoardCommand, BonusKind, Deal } from '../../src/domain/types';
import { emptyFeatures, sourceCardOrder } from './hitapps-source-authoring';
import { runSourceBot } from './hitapps-source-bot';
import { authorSourceCandidate, certifySourceRoute } from './hitapps-source-pipeline';

function demonstrate(deal: Deal, kind: BonusKind) {
  let board = deal.initial;
  const budget = deal.initial.movesLeft!;
  for (const [step, witness] of deal.winningPath.entries()) {
    if (step >= 20) break;
    const piles = kind === 'foundation' ? board.foundations : board.tableau;
    const index = piles.length;
    if (piles.every(pile => pile.length > 0)) {
      const expanded = { ...board, [kind === 'foundation' ? 'foundations' : 'tableau']: [...piles, []] };
      const candidates = legalCommands(expanded, deal).filter(action => action.type === 'transfer' && action.to.kind === kind &&
        action.to.index === index && playerActionAllowed(expanded, deal, action) && (kind === 'foundation'
          ? sourceCards(expanded, action.from, deal, action.root).some(id => deal.cards[id].leader)
          : action.from.kind === 'tableau' && expanded.tableau[action.from.index].some(id => !expanded.faceUp.includes(id))));
      for (const action of candidates.slice(0, 3)) {
        const applied = applyBoard(expanded, action, deal);
        if (typeof applied === 'string') continue;
        if (kind === 'tableau' && !applied.board.tableau.some((pile, index) => pile.some(id =>
          expanded.tableau[index].includes(id) && !expanded.faceUp.includes(id) && applied.board.faceUp.includes(id)))) continue;
        const accept = (input: Deal['initial'], move: BoardCommand) => playerActionAllowed(input, deal, move);
        const bot = runSourceBot({ ...deal, initial: applied.board }, 'Priority', 150, accept);
        const continuation = bot.status === 'WON' ? bot.path : findReferenceRoute(deal, applied.board, 250, true,
          performance.now() + 250, 'verified-specials', undefined, accept).path;
        if (!continuation) continue;
        const route = [action, ...continuation];
        const proof = certifySourceRoute({ ...deal, initial: expanded }, route);
        if (proof) return { focusIndex: step, route, proof, movesSpentBeforeFocus: budget - board.movesLeft! };
      }
    }
    const applied = applyBoard(board, witness, deal);
    if (typeof applied === 'string') break;
    board = applied.board;
  }
}

function author(level: number, kind: BonusKind) {
  const budget = 86;
  for (let offset = 1; offset <= 30; offset++) {
    const seed = 26700000 + level * 100 + offset;
    const template = metaTemplate({ topics: Array.from({ length: 7 }, (_, i) => (level + offset * 3 + 7 * i) % 53),
      size: 4, columns: kind === 'tableau' ? 3 : 4, slots: kind === 'foundation' ? 3 : 4,
      budget, difficulty: 'normal' }, `slot-lesson-${level}`, level);
    if (Object.keys(template.cards).length !== 35 || new Set(Object.values(template.cards).map(card =>
      card.text.normalize('NFC').toLocaleLowerCase('ru').replaceAll('ё', 'е').trim())).size !== 35) continue;
    const row = authorSourceCandidate(template, {
      input: { version: 'hitapps-input-v2', layout: 'random', stable: true, levelPenalty: 0,
        cardOrder: sourceCardOrder(template), features: emptyFeatures },
      difficulty: hitappsR4Difficulty, historyPenalty: 0, previousLosses: 0, strategy: { name: 'None' }, seeds: [seed],
      drawSeed: () => { throw Error('Slot lesson needs a fixed seed'); },
      findWitness(deal) {
        const played = runSourceBot(deal, 'Priority', 150, (board, action) => playerActionAllowed(board, deal, action));
        return played.status === 'WON' ? played.path : undefined;
      },
    });
    if (row.status !== 'CERTIFIED') continue;
    const deal: Deal = { ...row.deal, plannedReserve: 12, initial: { ...row.deal.initial, movesLeft: row.manifest.proof.cost + 12 },
      bonusSlots: { [kind]: { coins: kind === 'foundation' ? M1.upperSlot : M1.lowerSlot } } };
    const standard = certifySourceRoute(deal, deal.winningPath, 12);
    const demo = demonstrate(deal, kind);
    if (standard && demo) return { level, kind, seed, status: 'CERTIFIED_DRAFT', deal, standard, demo };
  }
  return { level, kind, status: 'UNKNOWN' };
}

const output = process.argv[2];
assert(output);
const candidates = [author(18, 'foundation'), author(22, 'tableau')];
writeFileSync(output, JSON.stringify({ candidates }) + '\n');
for (const candidate of candidates) console.log(candidate.level, candidate.kind, candidate.status);
