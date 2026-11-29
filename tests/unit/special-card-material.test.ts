import { expect, test } from 'vitest';
import { picturedSpecialsDeal, oneKeyDeal } from '../../src/content/campaign-v8-hitapps-specials';
import { applyBoard } from '../../src/domain/engine';
import { sourceCard, Kind } from '../../src/domain/hitapps-rules';
import { cardMaterialState } from '../../src/game/special-card-state';
import { specialCardCues } from '../../src/game/special-card-feedback';
import { cardArtwork } from '../../src/game/art';
import type { Board, Deal } from '../../src/domain/types';

test('a frozen bound half retains all three meanings and Undo restores the exact material', () => {
  const deal = picturedSpecialsDeal, original = JSON.stringify(deal.initial);
  expect(cardMaterialState(deal.initial, deal, 'shell-bottom')).toMatchObject({ ice: 2, bound: true, puzzle: 'bottom' });
  let board = deal.initial;
  for (const command of deal.winningPath.slice(0, 5)) {
    const next = applyBoard(board, command, deal); if (typeof next === 'string') throw Error(next); board = next.board;
  }
  expect(cardMaterialState(board, deal, 'shell-bottom')).toMatchObject({ ice: 0, bound: false, puzzle: 'bottom' });
  expect(cardMaterialState(deal.initial, deal, 'shell-bottom')).toMatchObject({ ice: 2, bound: true, puzzle: 'bottom' });
  expect(JSON.stringify(deal.initial)).toBe(original);
});

test('a used legacy key loses its marker without changing the saved key resource', () => {
  const d = oneKeyDeal;
  expect(cardMaterialState(d.initial, d, 'owl').key).toBe(1);
  const board = { ...d.initial, keys: ['single-key'] };
  expect(cardMaterialState(board, d, 'owl').key).toBe(0);
  expect(board.keys).toEqual(['single-key']);
});

test('native materials and committed transitions are independent from the legacy modifiers', () => {
  const a = { ...sourceCard(Kind.word, 2), ice: 2, bound: 2 as const, scissors: true,
    key: { type: 1, amount: 2, used: false }, gold: { health: 1, appeared: 0, activated: false } };
  const b = { ...sourceCard(Kind.category), lock: { type: 1, required: 2, collected: 0 } };
  const cards = { a: { id: 'a', category: 'x', text: 'А', explanation: '' }, b: { id: 'b', category: 'x', text: 'Б', leader: true, explanation: '' } };
  const before: Board = { rulesVersion: 4, tableau: [['a'], ['b']], foundations: [[]], stock: [], waste: [], faceUp: ['a', 'b'],
    collected: [], movesLeft: 10, phase: 'playing', hitapps: { move: 0, cards: { a, b }, spent: [], generatedGold: 0 } };
  const deal = { id: 'material-native', version: 1, title: '', cards, initial: before, winningPath: [], editorialStatus: '',
    hitapps: { policy: 'hitapps-rules4-v1', assemblies: [] } } as Deal;
  expect(cardMaterialState(before, deal, 'a')).toMatchObject({ ice: 2, bound: true, scissors: true, key: 2, gold: 1, order: 2 });
  expect(cardMaterialState(before, deal, 'b').locked).toEqual({ count: 0, goal: 2 });
  const after = structuredClone(before);
  Object.assign(after.hitapps!.cards.a, { ice: 1, bound: 1, key: { type: 1, amount: 2, used: true }, gold: { health: 0, appeared: 0, activated: true } });
  after.hitapps!.cards.b.lock!.collected = 2;
  const cues = specialCardCues(before, after, deal);
  expect(cues).toEqual([{ kind: 'thaw', id: 'a' }, { kind: 'cut', id: 'a', underIce: true }, { kind: 'key', id: 'a' },
    { kind: 'gold', id: 'a' }, { kind: 'unlock', id: 'b' }]);
  expect(specialCardCues(after, after, deal)).toEqual([]);
  expect(cardMaterialState(before, deal, 'a').ice).toBe(2);
});

test('native puzzle halves share the real completed illustration and emit one assembly cue', () => {
  const d = structuredClone(picturedSpecialsDeal);
  d.hitapps = { policy: 'hitapps-rules4-v1', assemblies: [{ tag: 1, halves: ['shell-top', 'shell-bottom'], card: 'turtle' }] };
  d.cards.turtle.image = 'art/campaign/turtle.svg';
  d.initial.hitapps = { move: 0, spent: [], generatedGold: 0, cards: Object.fromEntries(Object.keys(d.cards).map(id => [id, sourceCard(Kind.word)])) };
  const after = structuredClone(d.initial); after.hitapps!.spent.push('shell-top', 'shell-bottom');
  expect(cardArtwork(d.cards['shell-top'], d)).toBe('art/generated/turtle.webp');
  expect(cardArtwork(d.cards['shell-bottom'], d)).toBe('art/generated/turtle.webp');
  expect(specialCardCues(d.initial, after, d)).toContainEqual({ kind: 'join', id: 'turtle' });
});
