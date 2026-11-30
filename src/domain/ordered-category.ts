import type {Deal} from './types';
/** Native Rules4 stores ranks on board cards, including historical definitions
 * without the optional legacy leader.ordered flag. Read, never migrate them. */
export function orderedCategory(deal:Deal,category:string){
 return Object.values(deal.cards).some(card=>card.category===category&&
  (card.ordered||!card.leader&&(deal.initial.hitapps?.cards[card.id]?.order??card.rank??0)>0));
}
