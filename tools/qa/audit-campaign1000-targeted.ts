/** #238 independent fixed-sample visible-state policies; never read winningPath. */
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { extensionEntries } from '../../src/content/campaign1000';
import { applyBoard, legalCommands, freshSave } from '../../src/domain/engine';
import { playerActionAllowed } from '../../src/domain/player-actions';
import type { Board, BoardCommand, Deal } from '../../src/domain/types';
import { advanceRules4 } from './hitapps-rules4-oracle';
import { resolveHintRoute } from '../../src/domain/hint';
import { findContinue, verifiesContinue } from '../../src/domain/continuation';
import { buyContinue } from '../../src/domain/services';
import { BALANCE } from '../../src/domain/balance';
const level=Number(process.argv[2]);
assert([394,457,604,646,793,982].includes(level));
const visible=(b:Board)=>{const face=new Set(b.faceUp);return JSON.stringify([b.tableau.map(p=>p.map(c=>face.has(c)?c:'?')),b.foundations,b.stock.length,b.waste,b.collected,b.recyclesLeft,b.hitapps?.spent,Object.entries(b.hitapps?.cards??{}).filter(([id])=>face.has(id)).map(([id,c])=>[id,c.ice,c.bound,c.key?.used,c.lock?.collected,c.gold?.health,c.scissors])]);};
const hidden=(b:Board)=>b.tableau.flat().filter(c=>!b.faceUp.includes(c)).length;
const categories=(b:Board,d:Deal)=>new Set(b.foundations.flat().map(c=>d.cards[c].category));
function random(seed:number){let x=seed>>>0;return ()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)/4294967296;};}
function play(d:Deal,policy:number,seed:number){
 let b=d.initial,steps=0,branches=0,firstClear=-1,unknown='',lastClear=0,longestGap=0;const seen=new Set<string>();const rng=random(seed);const trace:BoardCommand[]=[];
 for(;b.phase==='playing'&&steps<500;steps++){
  seen.add(visible(b));
  const currentHomes=categories(b,d),free=b.foundations.filter(p=>!p.length).length;
  const options=legalCommands(b,d).filter(a=>playerActionAllowed(b,d,a)).flatMap(a=>{
   const r=applyBoard(b,a,d);if(typeof r==='string'||seen.has(visible(r.board)))return [];
   const n=r.board,clear=n.collected.length-b.collected.length,opened=categories(n,d);
   const newHome=[...opened].filter(c=>!currentHomes.has(c)).length;
   const moved=a.type==='transfer'&&a.to.kind==='foundation'?(n.foundations[a.to.index]?.length??0)-(b.foundations[a.to.index]?.length??0):0;
   const reveal=hidden(b)-hidden(n);
   const freeTable=n.tableau.filter(p=>!p.length).length-b.tableau.filter(p=>!p.length).length;
   // Policies intentionally differ from authoring finish/expose priorities. One penalizes new slot occupancy
   // under pressure; the other prioritizes conserving the stock and moving visible packets.
   const p=policy===0?clear*70+Math.max(0,moved)*4+reveal*13-newHome*(free<=1?24:4)+freeTable*9
      :clear*40+Math.max(0,moved)*7+reveal*19-newHome*(free<=1?12:2)+freeTable*17;
   const v=n.phase==='won'?1e9:p+(a.type==='draw'?(policy===0?3:-2):a.type==='recycle'?-9:a.type==='transfer'&&a.from.kind==='waste'?9:0)+rng()*8;
   return [{a,n,v}];
  }).sort((x,y)=>y.v-x.v);
  if(!options.length){unknown='NO_UNSEEN_ACTION';break;}
  if(options.length>1)branches++;
  const next=options[0];const oracle=advanceRules4(b,next.a,d);assert(oracle&&isDeepStrictEqual(oracle,next.n),'holdout engine/oracle '+d.id);
  if(next.n.collected.length>b.collected.length){if(firstClear<0)firstClear=steps+1;longestGap=Math.max(longestGap,steps+1-lastClear);lastClear=steps+1;}
  trace.push(next.a);b=next.n;
 }
 const status=b.phase==='won'?'WON':b.phase==='exhausted'?'EXHAUSTED':'UNKNOWN';
 return {status,steps,remaining:b.movesLeft,firstClear,longestGap,branches,unknown:status==='UNKNOWN'?(unknown||'STEP_CAP'):undefined,trace,board:b};
}

/** All probes are paired with prior holdout seeds. Extra budget is only a counterfactual. */
function step(b:Board,a:BoardCommand,d:Deal){
 assert(playerActionAllowed(b,d,a));const r=applyBoard(b,a,d),oracle=advanceRules4(b,a,d);
 assert(typeof r!=='string'&&oracle&&isDeepStrictEqual(r.board,oracle),'targeted replay '+d.id);return r.board;
}
function replay(b:Board,path:readonly BoardCommand[],d:Deal){for(const a of path)b=step(b,a,d);return b;}
const rows:Record<string,unknown>[]=[];
const entries=extensionEntries(level);
for(const entry of entries)for(const policy of [0,1]){
 const d=entry.deal,seed=(Math.imul(level,2654435761)^Math.imul(entry.seed,1597334677)^(policy?0xa4b1c32d:0x8a693f21))>>>0;
 const r=play(d,policy,seed);
 let b=d.initial;
 const checkpoints=[...new Set([Math.floor(r.steps*.25),Math.floor(r.steps*.65),Math.max(0,r.steps-8)])];
 const hints=[];
 for(let i=0;i<=r.trace.length;i++){
  if(checkpoints.includes(i)&&b.phase==='playing'){
   const t=performance.now(),answer=resolveHintRoute(b,d,4000);
   if(answer.status==='SOLVED')assert.equal(replay(b,answer.path,d).phase,'won');
   hints.push({step:i,moves:b.movesLeft,completed:b.collected.length,status:answer.status,path:answer.status==='SOLVED'?answer.path:undefined,ms:Math.round(performance.now()-t)});
  }
  if(i<r.trace.length)b=step(b,r.trace[i],d);
 }
 assert(isDeepStrictEqual(b,r.board));
 const save=freshSave(d,'target-'+level+'-'+entry.seed+'-'+entry.profile+'-'+policy);save.attempt.board=b;
 let continuation:Record<string,unknown>={status:'NOT_EXHAUSTED'};
 if(b.phase==='exhausted'){
  const t=performance.now(),result=findContinue(save.attempt,d,3000,performance.now()+1400);
  const proof=result.status==='PROVEN_RECOVERABLE'?{attemptId:save.attempt.id,deal:d,path:result.path}:undefined;
  continuation={status:result.status,ms:Math.round(performance.now()-t),completed:b.collected.length,remainingThemes:Object.values(d.cards).filter(c=>c.leader&&!b.collected.includes(c.id)).length};
  if(proof){
   assert(verifiesContinue(save.attempt,proof));
   const denied=structuredClone(save);denied.profile.coins=BALANCE.continueCoinPrice-1;
   assert(!buyContinue(denied,proof));assert.equal(denied.profile.coins,BALANCE.continueCoinPrice-1);
   save.profile.coins=BALANCE.continueCoinPrice;
   assert(buyContinue(save,proof));assert.equal(save.profile.coins,0);
   assert(!buyContinue(save,proof));assert.equal(replay(save.attempt.board,proof.path,d).phase,'won');
   continuation={...continuation,paidOnce:true,path:proof.path};
  }
 }
 let sensitivity:unknown;
 if(entry.profile==='support'){
  sensitivity=[10,20].map(extra=>{const test={...d,initial:{...d.initial,movesLeft:(d.initial.movesLeft??0)+extra}};
   const v=play(test,policy,seed);return {extra,status:v.status,steps:v.steps,remaining:v.remaining,completed:v.board.collected.length};});
 }
 rows.push({id:d.id,level,profile:entry.profile,seed,policy,cost:entry.cost,budget:d.initial.movesLeft,baseline:r.status,steps:r.steps,firstClear:r.firstClear,longestGap:r.longestGap,completed:b.collected.length,hints,continuation,sensitivity});
 mkdirSync('.recording/campaign1000-targeted',{recursive:true});writeFileSync('.recording/campaign1000-targeted/'+level+'.json',JSON.stringify(rows,null,2));
 console.log('TARGETED',level,entry.profile,policy,r.status,'hints',hints.map(h=>h.status).join('/'),'Continue',continuation.status);
}
assert.equal(rows.length,18);
console.log('TARGETED_COMPLETE',level,JSON.stringify(rows.map(r=>({profile:r.profile,policy:r.policy,baseline:r.baseline,completed:r.completed,hints:(r.hints as {status:string}[]).map(h=>h.status),continue:(r.continuation as {status:string}).status,sensitivity:r.sensitivity}))));
