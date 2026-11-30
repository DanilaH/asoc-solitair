import {applyBoard,sourceCards} from '../domain/engine';
import type {Board,BoardCommand,Deal} from '../domain/types';
/** Only current public cards may contribute a value; never inspect a closed stock. */
export function orderedNext(board:Board,deal:Deal,category:string){
 const members=Object.values(deal.cards).filter(c=>c.category===category&&!c.leader&&
  (board.hitapps?.cards[c.id]?.order??c.rank??0)>0);
 if(!members.length)return;
 const home=board.foundations.find(p=>p.some(id=>deal.cards[id].category===category))??[];
 const rank=Math.max(0,...home.map(id=>board.hitapps?.cards[id]?.order??deal.cards[id].rank??0))+1;
 const publicIds=new Set([...board.tableau.flat().filter(id=>board.faceUp.includes(id)),...board.waste.slice(-1),...board.foundations.flat()]);
 const known=members.find(c=>(board.hitapps?.cards[c.id]?.order??c.rank)===rank&&publicIds.has(c.id));
 return {rank,value:known?.text,direction:'По порядку ↑'};
}
/** A rank explanation is shown only if correcting rank ALONE makes the same
 * normative placement positive. Lock/binding/ice/category/Joker gates remain. */
export function orderedDropMessage(board:Board,deal:Deal,action:BoardCommand):string|undefined{
 if(action.type!=='transfer'||action.scissors||board.phase!=='playing'||!board.hitapps)return;
 const moving=sourceCards(board,action.from,deal,action.root),first=moving[0];if(!first)return;
 if(!moving.some(id=>board.hitapps!.cards[id].order>0))return;
 const target=(action.to.kind==='foundation'?board.foundations:action.to.kind==='tableau'?board.tableau:[])[action.to.index]?.at(-1);
 if(action.to.kind==='foundation'&&moving.length>1){
  const next=orderedNext(board,deal,deal.cards[first].category);
  return target?`В тему — по одной карте. Нужна №${next?.rank??1}.`:'Перенесите тему отдельно, затем добавляйте карты по одной.';
 }
 if(!target||typeof applyBoard(board,action,deal)!=='string')return;
 const source=board.hitapps.cards[first],targetState=board.hitapps.cards[target];
 if(source.order<=0||deal.cards[first].category!==deal.cards[target].category)return;
 const changedId=action.to.kind==='foundation'?first:target;
 const corrected=action.to.kind==='foundation'?targetState.order+1:source.order+1;
 if(corrected===board.hitapps.cards[changedId].order)return;
 const probe=structuredClone(board),definition={...deal,initial:structuredClone(deal.initial)};
 probe.hitapps!.cards[changedId].order=corrected;definition.initial.hitapps!.cards[changedId].order=corrected;
 try{if(typeof applyBoard(probe,action,definition)==='string')return;}catch{return;}
 return action.to.kind==='foundation'?`В тему нужна №${corrected}.`:`На столе №${source.order} кладётся на №${corrected}.`;
}
