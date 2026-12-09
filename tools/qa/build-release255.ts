/** Bounded admission of existing seeds, never a new generator or gameplay search. */
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {archivedCampaignCore} from '../../src/content/campaign';
import {playtestLatestCore} from '../../src/content/campaign-playtest';
import {semantic255} from '../../src/content/semantic255';
import {semanticOrder} from '../../src/content/semantic-sequences';
import {hitappsGeometry} from '../../src/content/hitapps-r4-bank';
import {playerActionAllowed} from '../../src/domain/player-actions';
import {supplementalPlayerRoutes} from '../../src/domain/player-witnesses';
import {knownContinuation} from '../../src/domain/solver';
import {adjustedMoveBudget} from '../../src/domain/difficulty';
import {authoringHash} from '../content/hitapps-authoring';
import {independentStep} from './playtest246-policy';
import type {BoardCommand,Deal} from '../../src/domain/types';
const out='docs/qa/issue255';mkdirSync(out,{recursive:true});
const previous=JSON.parse(readFileSync('.recording/pf253/packet-owner-policy.json','utf8')).rows as {id:string;proposedPath?:BoardCommand[]}[];
const normalized=new Map(previous.filter(r=>r.proposedPath).map(r=>[r.id,r.proposedPath!]));
function proof(deal:Deal,path:BoardCommand[]){
 let board=deal.initial,cost=0;const classes:Record<string,number>={};
 try{for(const action of path){
  if(!playerActionAllowed(board,deal,action))return;
  const next=independentStep(board,action,deal);if(next.consumedMoves===undefined)throw Error('Missing Rules4 move cost');cost+=next.consumedMoves;
  const key=action.type==='transfer'?action.to.kind:action.type;classes[key]=(classes[key]??0)+1;board=next.board;
 }if(board.phase==='won')return {cost,classes,remaining:board.movesLeft,hash:authoringHash(path)};}catch{return;}
}
const admissions:Record<string,unknown>={}, rows:Record<string,unknown>[]=[],exceptions:unknown[]=[];
for(let level=1;level<=200;level++){
 const bank=(level>=81&&level<=101?playtestLatestCore(level,'azur21-v1',15):archivedCampaignCore(level))!;
 const baselineBank=level>=81&&level<=101?playtestLatestCore(level,'azur21-v1',25)!:bank;
 const baseline=(seed:number,penalty:number)=>{
  const matches=(baselineBank.byLevel.get(level)??[]).filter(e=>e.record.seed===seed&&e.penalty===penalty);
  if(matches.length!==1)throw Error('Ambiguous original baseline L'+level+'/'+seed+'/'+penalty);
  return matches[0];
 };
 const entries=[...bank.byLevel.get(level)??[]].filter(e=>e.penalty===0);
 if(!entries.length)throw Error('No issued base seeds L'+level);
 const seeds=entries.map(entry=>{
  const source=entry.deal,deal=level<=5||source.training?source:semantic255(source,level);
  if(hitappsGeometry(source)!==hitappsGeometry(deal))throw Error('Geometry changed');
  for(const category of Object.keys(deal.orderedSequences??{}))semanticOrder(deal,category);
  let path:BoardCommand[]|undefined,receipt:ReturnType<typeof proof>;
  for(const candidate of [deal.winningPath,normalized.get(source.id),...supplementalPlayerRoutes(source)]){
   if(!candidate)continue;const checked=proof(deal,candidate);if(checked){path=candidate;receipt=checked;break;}
  }
  if(!receipt){const known=knownContinuation(deal.initial,deal,(b,a)=>playerActionAllowed(b,deal,a));if(known){receipt=proof(deal,known);path=known;}}
  return {entry,deal,path,receipt};
 });
 const groups=new Map<string,typeof seeds>();
 for(const seed of seeds){const key=seed.entry.record.baseId;groups.set(key,[...groups.get(key)??[],seed]);}
 for(const [setId,group]of groups){
  const C=Math.max(...group.map(s=>s.receipt?.cost??Infinity));
  for(const {entry,deal,path,receipt}of group){
   const current=baseline(entry.record.seed,0).deal.initial.movesLeft,protectedLesson=level<=5||Boolean(deal.training);
   const proposed=current===null?null:protectedLesson?current:Math.min(current,C+Math.max(12,Math.ceil(.15*C)));
   const variants=[...bank.byLevel.get(level)??[]].filter(v=>v.record.deal.id===entry.record.deal.id);
   const checks:Record<string,{moves:number|null;hash:string;routeHash:string;cost:number;remaining:number|null;classes:Record<string,number>}>={};
   let blocker=!receipt||!path?'BASELINE_PLAYER_PROOF_UNAVAILABLE':'';
   if(!blocker)for(const variant of variants){
    const moves=proposed===null?null:adjustedMoveBudget(proposed,variant.penalty,true);
    const candidate={...deal,initial:{...deal.initial,movesLeft:moves}},checked=proof(candidate,path!);
    if(!checked){blocker='PROPOSED_PENALTY_UNCERTIFIED:'+variant.penalty;break;}
    checks[String(variant.penalty)]={...checked,moves,routeHash:checked.hash,hash:authoringHash([candidate.initial,candidate.cards,candidate.hitapps])};
   }
   if(blocker){
    // Explicit baseline exception; never force a smaller budget or another field.
    exceptions.push({setId,sourceId:deal.id,seed:entry.record.seed,level,current,proposed,blocker,proof:receipt?.hash??null});
    for(const variant of variants){const candidate={...deal,initial:{...deal.initial,movesLeft:variant.deal.initial.movesLeft}},checked=path&&proof(candidate,path);
     if(!checked)throw Error('Baseline is not player-certified: '+variant.deal.id);
     checks[String(variant.penalty)]={...checked,moves:candidate.initial.movesLeft,routeHash:checked.hash,hash:authoringHash([candidate.initial,candidate.cards,candidate.hitapps])};}
   }
   const baseBudget=blocker?current:proposed;
   admissions[deal.id]={level,setId,seed:entry.record.seed,baseBudget,currentBudget:current,C,
    protectedLesson,geometryHash:authoringHash(hitappsGeometry(deal)),routeHash:receipt!.hash,cost:receipt!.cost,
    archiveInputHash:entry.record.sourceHash,inputHash:authoringHash({version:'rc255-v1',archiveInputHash:entry.record.sourceHash,
      seed:entry.record.seed,baseBudget,semantic:deal.orderedSequences??{}}),
    ...(JSON.stringify(path)!==JSON.stringify(deal.winningPath)?{path}:{}),variants:checks,
    semantic:deal.orderedSequences??{},...(blocker?{exception:blocker}:{})};
   for(const [penalty,check]of Object.entries(checks))rows.push({level,setId,sourceId:deal.id,seed:entry.record.seed,
    penalty:Number(penalty),current:baseline(entry.record.seed,Number(penalty)).deal.initial.movesLeft,
    proposed:check.moves,C,cost:check.cost,reserve:check.remaining,...check.classes,protectedLesson,
    routeHash:check.routeHash,boardHash:check.hash,exception:blocker||null});
  }
 }
 if(level%20===0)console.log('R255_ADMISSION '+JSON.stringify({level,seeds:Object.keys(admissions).length,variants:rows.length,exceptions:exceptions.length}));
}
const result={version:'rc255-v1',formula:'min(Bcurrent,C+max(12,ceil(.15*C)))',entries:admissions};
// A lazy data string avoids parsing a large object AST in ordinary/archive boot.
writeFileSync('src/content/release255-admission.ts','// Generated by tools/qa/build-release255.ts; independently replayed existing seeds.\nexport default '+JSON.stringify(JSON.stringify(result))+';\n');
writeFileSync(out+'/BUDGET_COMPARISON.json',JSON.stringify({version:result.version,scope:'existing seed sets only; independent finite player replay, not human or optimal play',rows,exceptions},null,2));
const cols=['level','setId','sourceId','seed','penalty','current','proposed','C','cost','reserve','draw','recycle','tableau','foundation','protectedLesson','exception'];
writeFileSync(out+'/BUDGET_COMPARISON.csv',[cols.join(','),...rows.map(r=>cols.map(k=>JSON.stringify(r[k]??'')).join(','))].join('\n')+'\n');
console.log('R255_ADMISSION_COMPLETE '+JSON.stringify({seeds:Object.keys(admissions).length,variants:rows.length,exceptions:exceptions.length,tighter:rows.filter(r=>Number(r.proposed)<Number(r.current)).length}));
