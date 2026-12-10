/** #238 independent fixed-sample visible-state policies; never read winningPath. */
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { extensionEntries } from '../../src/content/campaign1000';
import { applyBoard, legalCommands, assertBoard } from '../../src/domain/engine';
import { playerActionAllowed } from '../../src/domain/player-actions';
import type { Board, BoardCommand, Deal } from '../../src/domain/types';
import { advanceRules4 } from './hitapps-rules4-oracle';
import { decodeExtensionRoute } from '../../src/content/campaign1000-codec';
import { campaignReserve, type CampaignDifficultyProfile } from '../../src/domain/campaign-reserve';
import { createHash } from 'node:crypto';
import candidates from './campaign1000-l604-candidates.json' with { type:'json' };
const segment=Number(process.argv[2]??0);
assert(Number.isInteger(segment)&&segment>=0&&segment<4);
const start=201+segment*200,end=start+199;
const selected=(l:number,cards:number)=>l<=242||cards>=120||[399,499,599,699,799,899,993].some(x=>l>=x&&l<=x+6)||l===1000;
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
 return {status,steps,remaining:b.movesLeft,firstClear,longestGap,branches,unknown:status==='UNKNOWN'?(unknown||'STEP_CAP'):undefined,trace};
}

const hash=(x:unknown)=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const originals=extensionEntries(604);
const old=originals.find(e=>e.seed===20321612&&e.profile==='standard')!.deal;
const keys=Object.keys(old.cards);
const structural=new Set<string>();
for(let l=201;l<=1000;l++)for(const e of extensionEntries(l))if(e.profile==='standard')structural.add(e.structuralHash);
assert.equal(structural.size,2400);
const results=[];
for(const c of candidates){
 assert.equal(hash(old.cards),c.populationHash);
 assert(!structural.has(c.structuralHash));structural.add(c.structuralHash);
 const tableau=c.tableau.map(p=>p.map(i=>keys[i])),stock=c.stock.map(i=>keys[i]),winningPath=decodeExtensionRoute(c.route);
 assert.equal(winningPath.length,c.cost);assert.equal(new Set([...tableau.flat(),...stock]).size,120);
 const categories=new Map<string,number>();
 const token=(id:string)=>{const card=old.cards[id],m=old.initial.hitapps!.cards[id];if(!categories.has(card.category))categories.set(card.category,categories.size);return [categories.get(card.category),m.kind,m.order,m.puzzle,m.ice,m.bound,m.scissors,m.lock?.type,m.key?.type,m.gold?.health];};
 assert.equal(hash([tableau.map(p=>p.map(token)),stock.map(token),old.initial.foundations.length]),c.structuralHash);
 for(const p of c.proofs){
 const [profile,budget,reserve,boardHash,routeHash,traceHash]=p as [CampaignDifficultyProfile,number,number,string,string,string];
 const d:Deal={...old,id:'campaign-ha4-604-'+c.seed+'-extension1000-r2-'+profile,version:old.version+1,initial:{...old.initial,tableau,stock,faceUp:tableau.map(p=>p.at(-1)!),movesLeft:budget},winningPath,campaignProfile:profile,plannedReserve:reserve};
 assert.equal(reserve,campaignReserve(c.cost,d.difficultyTier!,profile));assert.equal(budget,c.cost+reserve);
 assert.equal(hash(d.initial),boardHash);assert.equal(hash(d.winningPath),routeHash);
 assertBoard(d.initial,d);let b=d.initial;const trace:string[]=[];
 for(const action of d.winningPath){assert(playerActionAllowed(b,d,action));const a=applyBoard(b,action,d),o=advanceRules4(b,action,d);assert(typeof a!=='string'&&o&&isDeepStrictEqual(a.board,o));b=a.board;trace.push(hash(b));}
 assert.equal(b.phase,'won');assert.equal(b.movesLeft,reserve);assert.equal(hash(trace),traceHash);
 for(const policy of [0,1]){const seed=(Math.imul(604,2654435761)^Math.imul(c.seed,1597334677)^(policy?0xa4b1c32d:0x8a693f21))>>>0;
 results.push({id:d.id,seed:c.seed,profile,policy,budget,reserve,cost:c.cost,...play(d,policy,seed)});}
 }
}
assert.equal(results.length,12);mkdirSync('.recording/campaign1000-l604',{recursive:true});
writeFileSync('.recording/campaign1000-l604/results.json',JSON.stringify({certificates:6,structural:structural.size,results},null,2));
console.log('L604_RESELECTION',JSON.stringify(results.map(r=>({seed:r.seed,profile:r.profile,policy:r.policy,status:r.status,steps:r.steps,remaining:r.remaining}))));
