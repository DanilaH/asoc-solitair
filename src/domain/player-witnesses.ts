import bank from '../content/player-witness253-bank';
import type { BoardCommand,Deal } from './types';
const data=JSON.parse(bank) as {routes:BoardCommand[][];byId:Record<string,number>};
/** Candidate proof only: solver still replays every action, budget and current state. */
export function supplementalPlayerRoutes(deal:Deal):readonly BoardCommand[][]{
  const index=data.byId[deal.id];return index===undefined?[]:[data.routes[index]];
}
