/** #238 bounded independent candidate selection; not product data. */
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { extensionEntries } from '../../src/content/campaign1000';
import { applyBoard, assertBoard, legalCommands } from '../../src/domain/engine';
import { playerActionAllowed } from '../../src/domain/player-actions';
import { referenceActions } from '../../src/domain/ordinary-search';
import { campaignReserve, type CampaignDifficultyProfile } from '../../src/domain/campaign-reserve';
import type { Board, BoardCommand, Deal } from '../../src/domain/types';
import { advanceRules4 } from './hitapps-rules4-oracle';
const out='.recording/l604-wave-search', mode=process.argv[2];
assert(mode==='select'||mode==='holdout');
mkdirSync(out,{recursive:true});
const hash=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
function rng(seed:number){let x=seed>>>0;return ()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)/4294967296;};}
function mix<T>(a:readonly T[],r:()=>number){const x=[...a];for(let i=x.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[x[i],x[j]]=[x[j],x[i]];}return x;}
const oldEntries=extensionEntries(604);
const donor=oldEntries.find(e=>e.seed===20321612&&e.profile==='standard')!;
const original=oldEntries.find(e=>e.seed===20321611&&e.profile==='standard')!;
const cards=donor.deal.cards, groups=Object.values(cards).filter(c=>c.leader).map(c=>c.category);
assert.equal(groups.length,20);assert.equal(Object.keys(cards).length,120);
assert(Object.values(donor.deal.initial.hitapps!.cards).every(m=>m.kind<=1&&!m.order&&!m.puzzle&&!m.ice&&!m.bound&&!m.scissors&&!m.lock&&!m.key&&!m.gold));
const profiles=['support','standard','challenge'] as const;
const struct=(d:Deal)=>{const groups=new Map<string,number>();const tok=(id:string)=>{const c=d.cards[id],m=d.initial.hitapps!.cards[id];if(!groups.has(c.category))groups.set(c.category,groups.size);return [groups.get(c.category),m.kind,m.order,m.puzzle,m.ice,m.bound,m.scissors,m.lock?.type,m.key?.type,m.gold?.health];};return hash([d.initial.tableau.map(p=>p.map(tok)),d.initial.stock.map(tok),d.initial.foundations.length]);};
assert.equal(struct(donor.deal),donor.structuralHash);
const geometry=(d:Deal)=>hash([d.initial.tableau,d.initial.stock,d.initial.hitapps!.cards]);
function build(seed:number,trial:number):Deal{
 const r=rng(seed), ordered=mix(groups,r);
 const sizes=[6,7,8,9,10],tableau:string[][]=sizes.map(()=>[]);
 const placed:{id:string; wave:number; leader:boolean}[][]=sizes.map(()=>[]);
 const stock:string[]=[];
 // Keep the exact population, dimensions, foundations and ordinary Rules4.
 // Spread two cards per category onto distinct available columns if possible;
 // four per category appear in a shuffled 3–5 category stock wave, with the
 // leader before its own members. Early waves are nearer the exposed edge.
 let start=0,wave=0;
 const width=3+trial%3;
 while(start<ordered.length){
  const batch=ordered.slice(start,start+width);start+=width;
  const queues:string[][]=[];
  for(const cat of batch){
   const members=mix(Object.values(cards).filter(c=>c.category===cat&&!c.leader).map(c=>c.id),r);
   const leader=Object.values(cards).find(c=>c.category===cat&&c.leader)!.id;
   const leaderUp=r()<.6;
   const top=leaderUp?[leader,members[0]]:members.slice(0,2);
   const used=new Set(top);
   const available=[leader,...members].filter(id=>!used.has(id));
   queues.push(available[0]===leader?[leader,...mix(available.slice(1),r)]:mix(available,r));
   const occupied=new Set<number>();
   for(const id of top){
    let cols=mix(sizes.map((_,i)=>i).filter(i=>placed[i].length<sizes[i]&&!occupied.has(i)),r);
    if(!cols.length)cols=mix(sizes.map((_,i)=>i).filter(i=>placed[i].length<sizes[i]),r);
    assert(cols.length); const column=cols[0];occupied.add(column);
    placed[column].push({id,wave,leader:!!cards[id].leader});
   }
  }
  while(queues.some(q=>q.length)){const active=mix(queues.filter(q=>q.length),r);for(const q of active)stock.push(q.shift()!);}
  wave++;
 }
 for(let i=0;i<sizes.length;i++)tableau[i]=placed[i].sort((a,b)=>b.wave-a.wave||Number(a.leader)-Number(b.leader)).map(x=>x.id);
 assert.deepEqual(tableau.map(p=>p.length),sizes);assert.equal(stock.length,80);
 const d:Deal={...donor.deal,id:'campaign-ha4-604-'+seed+'-extension1000-r2-standard',initial:{...donor.deal.initial,tableau,stock,faceUp:tableau.map(p=>p.at(-1)!),movesLeft:280},winningPath:[]};
 assert.equal(new Set([...tableau.flat(),...stock]).size,120);assertBoard(d.initial,d);return d;
}
// Visible information only; normalized interchangeable empty piles, no
// reading witness or hidden order to select an action. Selection policies
// 0/1 and holdout policies 2/3/4 have disjoint seed salts and weights.
function visible(b:Board){
 const face=new Set(b.faceUp);
 return JSON.stringify([b.tableau.map(p=>p.map(id=>face.has(id)?id:'?').join(',')).sort(),b.foundations.map(p=>p.join(',')).sort(),b.stock.length,b.waste,b.collected.slice().sort()]);
}
const hidden=(b:Board)=>b.tableau.flat().filter(id=>!b.faceUp.includes(id)).length;
function play(d:Deal,policy:number,seed:number){
 const random=rng(seed),seen=new Set<string>(),path:BoardCommand[]=[], divergence:string[]=[];
 let b=d.initial,firstClear=-1,lastClear=0,longestGap=0,branchStates=0;
 const weights=[
 [90,18,23,4,9,0,10],
 [55,12,38,4,15,-2,6],
 [75,10,14,14,10,2,9],
 [45,27,18,3,22,-3,12],
 [110,7,32,9,7,4,5],
 ][policy];
 for(let n=0;b.phase==='playing'&&n<400;n++){
  seen.add(visible(b));
  const free=b.foundations.filter(p=>!p.length).length;
  const choices=referenceActions(b,d).filter(a=>playerActionAllowed(b,d,a)).flatMap(a=>{
   const q=applyBoard(b,a,d);if(typeof q==='string'||seen.has(visible(q.board)))return [];
   const next=q.board,cleared=next.collected.length-b.collected.length;
   const advance=next.foundations.flat().length+next.collected.length-b.foundations.flat().length-b.collected.length;
   const newHome=next.foundations.filter(p=>p.length).length-b.foundations.filter(p=>p.length).length;
   const expose=hidden(b)-hidden(next);
   const freeTable=next.tableau.filter(p=>!p.length).length-b.tableau.filter(p=>!p.length).length;
   const score=next.phase==='won'?1e9:weights[0]*cleared+weights[1]*advance+weights[2]*expose-weights[3]*Math.max(0,newHome)*(free<=1?3:1)+weights[4]*freeTable+
    (a.type==='draw'?weights[5]:a.type==='recycle'?-12:a.from.kind==='waste'?weights[6]:0)+random()*12;
   return [{a,next,score,key:visible(next)}];
  }).sort((x,y)=>y.score-x.score);
  if(!choices.length)break;
  if(new Set(choices.map(q=>q.key)).size>1)branchStates++;
  const {a,next}=choices[0];const independent=advanceRules4(b,a,d);
  assert(independent&&isDeepStrictEqual(next,independent),'Rules4 differential '+d.id);
  if(next.collected.length>b.collected.length){if(firstClear<0)firstClear=n+1;longestGap=Math.max(longestGap,n+1-lastClear);lastClear=n+1;}
  path.push(a);divergence.push(visible(next));b=next;
 }
 return {status:b.phase==='won'?'WON':b.phase==='exhausted'?'EXHAUSTED':'UNKNOWN',steps:path.length,remaining:b.movesLeft,firstClear,longestGap,branchStates,remainingThemes:Object.values(cards).filter(c=>c.leader&&!b.collected.includes(c.id)).length,path,stateHash:hash(divergence)};
}
function variant(d:Deal,cost:number,profile:CampaignDifficultyProfile):Deal{
 const reserve=campaignReserve(cost,'superhard',profile);
 return {...d,id:d.id.replace(/-(support|standard|challenge)$/,'-'+profile),initial:{...d.initial,movesLeft:cost+reserve},campaignProfile:profile,plannedReserve:reserve};
}
function certificate(d:Deal){
 let b=d.initial;const trace:string[]=[];
 for(const a of d.winningPath){assert(playerActionAllowed(b,d,a));const x=applyBoard(b,a,d),o=advanceRules4(b,a,d);assert(typeof x!=='string'&&o&&isDeepStrictEqual(x.board,o));b=x.board;trace.push(hash(b));}
 assert.equal(b.phase,'won');assert.equal(b.movesLeft,d.plannedReserve);
 return [d.initial.movesLeft,d.plannedReserve,hash(d.initial),hash(d.winningPath),hash(trace)];
}
type Candidate={seed:number;deal:Deal;cost:number;structuralHash:string;geometryHash:string;populationHash:string;proofs:ReturnType<typeof certificate>[];selection:ReturnType<typeof play>[]};
if(mode==='select'){
 const used=new Set<string>();
 for(let l=201;l<=1000;l++)for(const e of extensionEntries(l))if(e.profile==='standard')used.add(e.structuralHash);
 assert.equal(used.size,2400);
 const trials:Record<string,unknown>[]=[];let selected:Candidate|undefined;
 for(let t=0;t<32;t++){
  const seed=20321900+t,d=build(seed,t),shape=struct(d);
  if(used.has(shape)){trials.push({seed,status:'DUPLICATE'});continue;}
  const warm=[0,1].map(p=>play(d,p,seed^(0x1058ac01+p*65791)));
  const won=warm.filter(x=>x.status==='WON').sort((a,b)=>a.steps-b.steps);
  if(!won.length||won[0].steps>245||won[0].steps<175){trials.push({seed,status:'COST_OR_ROUTE',warm:warm.map(x=>[x.status,x.steps])});continue;}
  const cost=won[0].steps;
  const certified={...d,winningPath:won[0].path};
  const support=variant(certified,cost,'support');
  const selection=[0,1].flatMap(p=>[0,1].map(i=>play(support,p,(seed^(0x46a75bd1+p*65791+i*7919))>>>0)));
  const successes=selection.filter(x=>x.status==='WON');
  trials.push({seed,status:'SELECTION',cost,win:successes.length,branchStates:successes.map(x=>x.branchStates)});
  if(successes.length<3||!successes.some(x=>x.firstClear>=8&&x.branchStates>=35)||new Set(successes.map(x=>x.stateHash)).size<2)continue;
  const proofs=profiles.map(p=>certificate(variant(certified,cost,p)));
  selected={seed,deal:variant(certified,cost,'standard'),cost,structuralHash:shape,geometryHash:geometry(d),populationHash:hash(cards),proofs,selection};
  break; // Frozen before the holdout job; never pick a replacement after seeing holdout.
 }
 writeFileSync(out+'/trials.json',JSON.stringify(trials,null,2));assert(selected,'no candidate met predeclared selection in 32 trials');
 writeFileSync(out+'/candidate.json',JSON.stringify(selected));
 console.log('L604_SELECTED '+JSON.stringify({seed:selected.seed,cost:selected.cost,shape:selected.structuralHash,selectionWins:selected.selection.filter(x=>x.status==='WON').length,proofs:selected.proofs,trials:trials.length}));
}else{
 const candidate=JSON.parse(readFileSync(out+'/candidate.json','utf8')) as Candidate;
 assert.equal(candidate.populationHash,hash(cards));assert.deepEqual(candidate.deal.cards,cards);
 assert.equal(candidate.structuralHash,struct(candidate.deal));assert.equal(candidate.geometryHash,geometry(candidate.deal));
 const rows:Record<string,unknown>[]=[];
 const cases=[{seed:candidate.seed,deal:candidate.deal,cost:candidate.cost,arm:'candidate'},...oldEntries.filter(e=>e.profile==='standard').map(e=>({seed:e.seed,deal:e.deal,cost:e.cost,arm:e.seed===original.seed?'retired':'retained'}))];
 for(const c of cases)for(const profile of profiles){
  const d=variant(c.deal,c.cost,profile);
  if(c.arm==='candidate')assert.deepEqual(certificate(d),candidate.proofs[profiles.indexOf(profile)]);
  for(const policy of [2,3,4])for(let i=0;i<3;i++){
   // Matched seeds independent of the board/candidate selection. No retries after viewing.
   const seed=(0x713a427f^Math.imul(policy+1,2654435761)^Math.imul(i+1,1597334677))>>>0;
   rows.push({arm:c.arm,seed:c.seed,profile,policy,trial:i,...play(d,policy,seed)});
  }
 }
 const summary=cases.map(c=>({seed:c.seed,arm:c.arm,cost:c.cost,profiles:profiles.map(profile=>{const subset=rows.filter(x=>x.seed===c.seed&&x.profile===profile);return {profile,n:subset.length,won:subset.filter(x=>x.status==='WON').length,unknown:subset.filter(x=>x.status==='UNKNOWN').length,policies:[2,3,4].map(p=>subset.filter(x=>x.policy===p&&x.status==='WON').length),distinctWinningRoutes:new Set(subset.filter(x=>x.status==='WON').map(x=>x.stateHash)).size};})}));
 const report=summary[0].profiles;
 const admitted=report[0].won>=5&&report[0].policies.every(n=>n>=1)&&report[0].distinctWinningRoutes>=2&&report[1].won>=2&&report[2].won>=1;
 writeFileSync(out+'/holdout.json',JSON.stringify({summary,admitted,rows}));
 console.log('L604_HOLDOUT '+JSON.stringify({summary,admitted}));
 assert(admitted,'frozen candidate failed independent holdout; no production admission');
 const ids=Object.keys(cards);
 console.log('L604_ADMITTED_PACK '+JSON.stringify({seed:candidate.seed,cost:candidate.cost,tableau:candidate.deal.initial.tableau.map(p=>p.map(id=>ids.indexOf(id))),stock:candidate.deal.initial.stock.map(id=>ids.indexOf(id)),path:candidate.deal.winningPath,populationHash:candidate.populationHash,structuralHash:candidate.structuralHash,geometryHash:candidate.geometryHash,proofs:candidate.proofs}));
}
