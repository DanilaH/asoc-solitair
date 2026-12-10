/** #238 independent fixed-sample visible-state policies; never read winningPath. */
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { extensionEntries } from '../../src/content/campaign1000';
import { applyBoard, legalCommands } from '../../src/domain/engine';
import { playerActionAllowed } from '../../src/domain/player-actions';
import type { Board, BoardCommand, Deal } from '../../src/domain/types';
import { advanceRules4 } from './hitapps-rules4-oracle';
const segment=Number(process.argv[2]??0);
assert(Number.isInteger(segment)&&segment>=0&&segment<4);
const pairs=[[224,350],[230,223],[301,322],[315,343],[417,396],[494,536],[515,431],[604,625],[741,734],[767,788],[846,860],[949,928]];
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
   const p=policy===2?clear*80+(n.foundations.flat().length+n.collected.length-b.foundations.flat().length-b.collected.length)*((d.campaignLevel??0)%2?35:8)+reveal*((d.campaignLevel??0)%2?12:48)+freeTable*5+r.events.filter(e=>['key','unlock','ice','cut','unbind','assemble'].includes(e.type)).length*16:policy===0?clear*70+Math.max(0,moved)*4+reveal*13-newHome*(free<=1?24:4)+freeTable*9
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
 return {status,steps,remaining:b.movesLeft,firstClear,longestGap,branches,unknown:status==='UNKNOWN'?(unknown||'STEP_CAP'):undefined,remainingThemes:Object.values(d.cards).filter(c=>c.leader&&!b.collected.includes(c.id)).length,hidden:hidden(b),stock:b.stock.length,waste:b.waste.length,freeFoundations:b.foundations.filter(x=>!x.length).length,trace};
}

const rows:Record<string,unknown>[]=[];
for(const [target,control] of pairs.slice(segment*3,segment*3+3))for(const [level,arm] of [[target,'problem'],[control,'control']] as const){
 const entries=extensionEntries(level).filter(e=>e.profile==='support');
 assert.equal(entries.length,3);
 for(const entry of entries)for(const policy of [0,1,2]){
 const seed=(Math.imul(level,2654435761)^Math.imul(entry.seed,1597334677)^(policy===0?0x8a693f21:policy===1?0xa4b1c32d:0x1c431793))>>>0;
 for(const extra of [0,10,20]){
  const d={...entry.deal,initial:{...entry.deal.initial,movesLeft:(entry.deal.initial.movesLeft??0)+extra}};
  const result=play(d,policy,seed);
  rows.push({level,arm,pairedTarget:target,id:entry.deal.id,policy,seed,extra,baseBudget:entry.deal.initial.movesLeft,cost:entry.cost,tier:entry.deal.difficultyTier,cards:entry.deal.initial.stock.length+entry.deal.initial.tableau.flat().length,...result});
 }
 }
 mkdirSync('.recording/campaign1000-balance-probe',{recursive:true});
 writeFileSync('.recording/campaign1000-balance-probe/segment-'+segment+'.json',JSON.stringify(rows));
}
assert.equal(rows.length,162);
for(const arm of ['problem','control'])for(const extra of [0,10,20]){
 const x=rows.filter(r=>r.arm===arm&&r.extra===extra);
 console.log('BALANCE_PROBE '+JSON.stringify({segment,arm,extra,n:x.length,won:x.filter(r=>r.status==='WON').length,exhausted:x.filter(r=>r.status==='EXHAUSTED').length,unknown:x.filter(r=>r.status==='UNKNOWN').length}));
}
