// Offline bounded proof search only; never imported by runtime issuance or balance.
import {readFileSync,writeFileSync}from'node:fs';
import {findDeal}from'../../src/content/campaign';
import {applyBoard,boardKey,legalCommands,sourceCards}from'../../src/domain/engine';
import {playerActionAllowed}from'../../src/domain/player-actions';
import {independentStep}from'./playtest246-policy';
import type {BoardCommand,Board}from'../../src/domain/types';
const blocked=JSON.parse(readFileSync('docs/qa/issue253/PF02_BLOCKERS.json','utf8'));
const rows:any[]=[];
for(const level of [98,45]){
 const defs=blocked.definitions.filter((r:any)=>r.level===level).sort((a:any,b:any)=>a.budget-b.budget),deal=findDeal(defs[0].id)!;
 for(let seed=1;seed<=32;seed++){
  let rng=seed,state=deal.initial;const path:BoardCommand[]=[],seen=new Set<string>();
  const random=()=>{rng^=rng<<13;rng^=rng>>>17;rng^=rng<<5;return(rng>>>0)/4294967296;};
  const start=performance.now();
  while(state.phase==='playing'&&path.length<500&&performance.now()-start<20000){
   seen.add(boardKey(state));const options:any[]=[];
   for(const action of legalCommands(state,deal)){
    if(!playerActionAllowed(state,deal,action))continue;
    const next=applyBoard(state,action,deal);if(typeof next==='string'||seen.has(boardKey(next.board)))continue;
    const moving=action.type==='transfer'?sourceCards(state,action.from,deal,action.root):[];
    const newlyOpen=next.board.faceUp.length-state.faceUp.length;
    let value=(next.board.collected.length-state.collected.length)*8+Math.max(0,newlyOpen)*2;
    if(action.type==='transfer'){
     value+=action.to.kind==='foundation'?9:2;
     if(action.to.kind==='tableau'&&action.from.kind==='tableau'&&state.tableau[action.from.index].length===moving.length&&state.tableau[action.to.index].length===0)value-=8;
     if(action.scissors)value+=3;
    }
    value+=(random()-.5)*(seed%4===0?25:seed%3===0?12:6);
    options.push({action,next:next.board,value});
   }
   options.sort((a,b)=>b.value-a.value);if(!options.length)break;
   state=options[0].next;path.push(options[0].action);
  }
  const row:any={level,id:deal.id,seed,status:state.phase==='won'?'FOUND':'UNKNOWN',actions:path.length,remaining:state.movesLeft,ms:Math.round(performance.now()-start)};
  if(state.phase==='won'){
   let b:Board=deal.initial;for(const a of path){if(!playerActionAllowed(b,deal,a))throw Error('Invalid player proof');b=independentStep(b,a,deal).board;}if(b.phase!=='won')throw Error('Finite oracle failure');row.path=path;
  }
  rows.push(row);writeFileSync('.recording/pf253/retained-player-probe.json',JSON.stringify({offlineOnly:true,maxSeeds:32,maxSteps:500,deadlinePerRunMs:20000,rows},null,2));
  console.log('PF253_PLAYER_PROBE '+JSON.stringify({...row,path:undefined}));if(row.status==='FOUND')break;
 }
}
