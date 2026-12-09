import { hitappsGoals } from '../domain/hitapps-board';
import type { Deal } from '../domain/types';

const members = new WeakMap<Deal, Set<string>>();
function wordIds(deal: Deal) {
  let ids = members.get(deal);
  if (!ids) {
    const goals = deal.hitapps ? hitappsGoals(deal) : Object.keys(deal.cards);
    ids = new Set(goals.filter(id => !deal.cards[id].leader)); members.set(deal, ids);
  }
  return ids;
}
/** Category progress counts semantic members. Drag size counts physical cards separately. */
export function categoryWordTotal(deal: Deal, category: string) {
  return [...wordIds(deal)].filter(id => deal.cards[id].category === category).length;
}
export function categoryWordsPresent(deal: Deal, cards: readonly string[]) {
  const ids = wordIds(deal);
  return cards.filter(id => ids.has(id)).length;
}
