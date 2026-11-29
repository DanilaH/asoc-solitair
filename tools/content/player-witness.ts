import { applyBoard,sourceCards } from '../../src/domain/engine';
import { playerActionAllowed,playerPacket } from '../../src/domain/player-actions';
import type { BoardCommand,Deal } from '../../src/domain/types';
/** Candidate conversion only. Independent certification still owns admission. */
export function playerWitness(deal:Deal,path:readonly BoardCommand[]):BoardCommand[]|undefined{
  let board=deal.initial;const result:BoardCommand[]=[];
  for(const original of path){
    const count=original.type==='transfer'&&original.to.kind==='foundation'&&
      sourceCards(board,original.from,deal,original.root).some(id=>board.hitapps?.cards[id]?.order)?
      sourceCards(board,original.from,deal,original.root).length:1;
    for(let n=0;n<count;n++){
      const action=original.type==='transfer'&&!original.scissors?{...original,root:playerPacket(board,original.from,deal,sourceCards(board,original.from,deal)).root}:original;
      if(!playerActionAllowed(board,deal,action))return;
      const next=applyBoard(board,action,deal);if(typeof next==='string')return;
      board=next.board;result.push(action);
    }
  }
  return board.phase==='won'?result:undefined;
}
