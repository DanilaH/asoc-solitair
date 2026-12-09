import { expect, it } from 'vitest';
import { applyBoard, sourceCards } from '../../src/domain/engine';
import { sourceCard, Kind } from '../../src/domain/hitapps-rules';
import { findDeal } from '../../src/content/campaign';
import { playerActionAllowed, playerPacket } from '../../src/domain/player-actions';
import { resolveHintRoute } from '../../src/domain/hint';
import { verifiesContinue } from '../../src/domain/continuation';
import { findReferenceRoute } from '../../src/domain/ordinary-search';
import { knownContinuation,continuationLookup } from '../../src/domain/solver';
import type { Board, BoardCommand, Deal } from '../../src/domain/types';

function ordinaryPair(): Deal {
  const cards = { topic: { id: 'topic', category: 'topic', leader: true, text: 'Тема', explanation: 'Общая тема' },
    one: { id: 'one', category: 'topic', text: 'Первое', explanation: 'Первое слово' }, two: { id: 'two', category: 'topic', text: 'Второе', explanation: 'Второе слово' } };
  const initial: Board = { rulesVersion: 4, tableau: [['one', 'two']], foundations: [['topic']], stock: [], waste: [],
    faceUp: ['topic', 'one', 'two'], collected: [], movesLeft: 2, phase: 'playing',
    hitapps: { move: 0, spent: [], generatedGold: 0, cards: { topic: sourceCard(Kind.category), one: sourceCard(Kind.word), two: sourceCard(Kind.word) } } };
  return { id: 'packet-fixture', version: 1, title: 'Packet fixture', cards, initial, editorialStatus: 'unit-fixture',
    hitapps: { policy: 'hitapps-rules4-v1', assemblies: [] }, winningPath: [
      { type: 'transfer', from: { kind: 'tableau', index: 0 }, to: { kind: 'foundation', index: 0 }, root: 1 },
      { type: 'transfer', from: { kind: 'tableau', index: 0 }, to: { kind: 'foundation', index: 0 } },
    ] };
}
it('preserves archived normative roots while the player can move only the complete ordinary packet', () => {
  const deal = ordinaryPair(), partial = deal.winningPath[0];
  if (partial.type !== 'transfer') throw Error('Fixture action');
  const full: BoardCommand = { ...partial, root: undefined };
  expect(typeof applyBoard(deal.initial, partial, deal)).not.toBe('string');
  expect(playerActionAllowed(deal.initial, deal, partial)).toBe(false);
  expect(playerActionAllowed(deal.initial, deal, full)).toBe(true);
  const result = applyBoard(deal.initial, full, deal); if (typeof result === 'string') throw Error(result);
  expect(result.board.phase).toBe('won'); expect(result.consumedMoves).toBe(1);
});
it('the explicit ordered exception can peel an already-saved descending group without changing its state or rules', () => {
  const deal = findDeal('campaign-ha4-17-17002-521dd7d50128183f-334ebabc')!;
  let board = deal.initial;
  for (const action of deal.winningPath.slice(0, 21)) { const next = applyBoard(board, action, deal); if (typeof next === 'string') throw Error(next); board = next.board; }
  const from = { kind: 'tableau' as const, index: 1 }, before = structuredClone(board);
  const whole = sourceCards(board, from, deal), selected = playerPacket(board, from, deal, whole);
  expect(whole).toEqual(['workdays_5', 'workdays_4', 'workdays_3', 'workdays_2', 'workdays_1']);
  expect(selected.ids).toEqual(['workdays_1']);
  expect(playerActionAllowed(board, deal, deal.winningPath[21])).toBe(true);
  expect(board).toEqual(before); expect(board.rulesVersion).toBe(4);
});
it('rejects inaccessible cached hint/Continue tails and finds a finite whole-packet alternative', () => {
  const deal = ordinaryPair();
  const hint = resolveHintRoute(deal.initial, deal); expect(hint.status).toBe('SOLVED');
  if (hint.status !== 'SOLVED') throw Error('Missing player proof');
  expect(hint.path).toHaveLength(1); expect(playerActionAllowed(deal.initial, deal, hint.path[0])).toBe(true);
  const proof = { attemptId: 'lost', deal, path: deal.winningPath }, attempt = { id: 'lost', dealId: deal.id,
    board: { ...deal.initial, movesLeft: 0, phase: 'exhausted' as const } };
  expect(verifiesContinue(attempt, proof)).toBe(false);
  expect(verifiesContinue(attempt, { ...proof, path: hint.path })).toBe(true);
  const searched = findReferenceRoute(deal, deal.initial, 100, true, Infinity, 'verified-specials', () => deal.winningPath,
    (board, action) => playerActionAllowed(board, deal, action));
  expect(searched.status).toBe('FOUND'); expect(searched.path).toHaveLength(1);
});
it('retains a finite player route after an old ordered group transfer, with no extra moves or helper rights',()=>{
  const deal=findDeal('campaign-ha4-17-17002-521dd7d50128183f-334ebabc')!;
  let board=deal.initial;
  for(const action of deal.winningPath.slice(0,5)){const next=applyBoard(board,action,deal);if(typeof next==='string')throw Error(next);board=next.board;}
  expect(board.movesLeft).toBe(63);const before=structuredClone(board),accept=(b:Board,a:BoardCommand)=>playerActionAllowed(b,deal,a);
  const path=knownContinuation(board,deal,accept);expect(path).toHaveLength(63);
  expect(continuationLookup(board,deal,Infinity,accept)(board)).toBeTruthy();
  for(const action of path!){expect(accept(board,action)).toBe(true);const next=applyBoard(board,action,deal);if(typeof next==='string')throw Error(next);board=next.board;}
  expect(board.phase).toBe('won');expect(board.movesLeft).toBe(0);expect(before.movesLeft).toBe(63);
  const first=applyBoard(before,path![0],deal);if(typeof first==='string')throw Error(first);
  expect(knownContinuation(first.board,deal,accept)).toHaveLength(62);
  expect(verifiesContinue({id:'saved',dealId:deal.id,board:{...before,movesLeft:0,phase:'exhausted'}},{attemptId:'saved',deal,path:path!})).toBe(false);
});
