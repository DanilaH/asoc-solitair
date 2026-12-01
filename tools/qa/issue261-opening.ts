import { findDeal } from '../../src/content/campaign';
import { applyBoard, sourceCards } from '../../src/domain/engine';
import type { Save } from '../../src/domain/types';
import { boardFrame, layout } from '../../src/game/layout';

export function openingRoute(id: string) {
  const deal = findDeal(id);
  if (!deal?.campaignLevel || deal.campaignLevel > 8) throw Error('Expected a canonical opening deal');
  return { level: deal.campaignLevel, actions: deal.winningPath.length };
}

export function openingMove(save: Save, bounds: { x: number; y: number; width: number; height: number }, index: number) {
  const deal = findDeal(save.attempt.dealId);
  const command = deal?.winningPath[index];
  if (!deal || !command) throw Error('Missing canonical opening move');
  const expected = applyBoard(save.attempt.board, command, deal);
  if (typeof expected === 'string') throw Error(expected);
  const frame = boardFrame(bounds.width, bounds.height, save.settings.deckPosition, deal);
  const geometry = layout(save.attempt.board, deal, frame, save.settings.deckSide, save.settings.deckPosition);
  const point = (p: { x: number; y: number }) => ({ x: bounds.x + frame.offsetX + p.x * frame.unit, y: bounds.y + p.y * frame.unit });
  if (command.type !== 'transfer') return { points: [point(geometry.stock)], board: expected.board };
  const source = sourceCards(save.attempt.board, command.from, deal).at(-1);
  const from = geometry.poses.find(p => p.id === source), to = geometry.targets.find(t => t.location.kind === command.to.kind && t.location.index === command.to.index);
  if (!from || !to) throw Error('Missing visible opening pose');
  return { points: [point(from), point(to)], board: expected.board };
}
