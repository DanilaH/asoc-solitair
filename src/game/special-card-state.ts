import type { Board, Deal } from '../domain/types';
import { activeLocker, Kind } from '../domain/hitapps-rules';
import { frozenLayers } from '../domain/frozen-cards';
import { isBoundCard } from '../domain/bound-cards';
import { isPictureJoined, picturePair, puzzleHalf } from '../domain/puzzle-pairs';
import {orderedCategory} from '../domain/ordered-category';

export interface CardMaterialState {
  ice: number; bound: boolean; scissors: boolean; key: number; gold: number; order: number;
  locked?: { count: number; goal: number };
  puzzle?: 'top' | 'bottom'; booster?: 'magnet' | 'hammer';
}

/** Read-only projection: materials never own rules, resources or saved state. */
export function cardMaterialState(board: Board, deal: Deal, id: string): CardMaterialState {
  const native = board.hitapps?.cards[id], def = deal.cards[id];
  const pair = picturePair(deal, id), assembly = deal.hitapps?.assemblies.find(p => p.halves.includes(id));
  const linked = Object.entries(deal.bound?.scissorsByCard ?? {}).find(([, scissors]) => scissors === id)?.[0];
  const joined = pair ? isPictureJoined(board, pair) : assembly ? board.hitapps?.spent.includes(id) : false;
  return {
    ice: native?.ice ?? frozenLayers(board, deal, id),
    bound: native ? native.bound === 2 : isBoundCard(board, deal, id),
    scissors: native?.scissors ?? Boolean(linked && isBoundCard(board, deal, linked)),
    key: native ? native.key && !native.key.used ? native.key.amount : 0 : def.keyId && !board.keys?.includes(def.keyId) ? 1 : 0,
    gold: native ? native.gold?.health ?? 0 : deal.golden?.ids.includes(id) && !board.collected.includes(id) ? 1 : 0,
    order: native ? native.order || (def.leader&&orderedCategory(deal,def.category) ? -1 : 0) : def.ordered ? -1 : def.rank ?? 0,
    locked: native && activeLocker(native) ? { count: native.lock!.collected, goal: native.lock!.required } : undefined,
    puzzle: joined ? undefined : puzzleHalf(deal, id),
    booster: native?.kind === Kind.magnet ? 'magnet' : native?.kind === Kind.hammer ? 'hammer' : deal.starter?.cards[id],
  };
}
