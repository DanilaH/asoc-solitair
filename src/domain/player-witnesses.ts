import bank from '../content/player-witness253-bank';
import type { Board,BoardCommand,Deal } from './types';
const data=JSON.parse(bank) as {routes:BoardCommand[][];byId:Record<string,number>;
  savedRoutes:{board:Board;path:BoardCommand[]}[];savedById:Record<string,{index:number;prefix:number}[]>};
/** Candidate proof only: solver still replays every action, budget and current state. */
export function supplementalPlayerRoutes(deal:Deal):readonly BoardCommand[][]{
  const index=data.byId[deal.id];return index===undefined?[]:[data.routes[index]];
}
/** Exact retained certificate states; every returned tail is still replayed
 * against the current state, owner input policy and actual remaining budget. */
export function supplementalSavedPlayerRoutes(deal:Deal){
  return (data.savedById[deal.id]??[]).map(({index,prefix})=>({...data.savedRoutes[index],prefix}));
}
