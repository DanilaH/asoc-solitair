import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {archivedCampaignCore,campaignDeals,campaignIssuance,findDeal,selectCampaignDeal} from '../../src/content/campaign';
import {release255Core} from '../../src/content/release255';
import {semanticOrder} from '../../src/content/semantic-sequences';
import {semantic255} from '../../src/content/semantic255';
import {dailyForDay} from '../../src/content/daily';
import {DAILY_CALENDAR} from '../../src/config/campaign-meta';
import {releaseCandidate255} from '../../src/config/release-candidate';
import {c8CoreTeachingLevels,c8TeachingPresets} from '../../src/content/campaign-v8-ftue';
import {hitappsGeometry} from '../../src/content/hitapps-r4-bank';
import {independentStep} from './playtest246-policy';
import {authoringHash} from '../content/hitapps-authoring';
import {playerActionAllowed} from '../../src/domain/player-actions';
import {freshSave,dispatch} from '../../src/domain/engine';
import {campaignId} from '../../src/domain/progression';
import {decodeSave} from '../../src/platform/storage';
const rows:unknown[]=[],semantics:unknown[]=[],daily:unknown[]=[],transitions:unknown[]=[],lessons:unknown[]=[];
for(let level=1;level<=200;level++){
 const rc=release255Core(level,archivedCampaignCore(level));
 for(const entry of rc.byLevel.get(level)??[]){
  const deal=rc.byId.get(entry.deal.id+'-m1')?.deal??entry.deal;
  const source=deal.issuance255?findDeal(deal.issuance255.sourceId)!:findDeal(deal.id)!;
  assert(source,deal.id+' source resolver');assert.equal(hitappsGeometry(deal),hitappsGeometry(source));
  assert.deepEqual(source.initial.hitapps,deal.initial.hitapps);assert.deepEqual(source.bonusSlots,deal.bonusSlots);
  assert.deepEqual(source.extraHelpers,deal.extraHelpers);assert.deepEqual(source.recovery,deal.recovery);
  assert.equal(authoringHash([deal.initial,deal.cards,deal.hitapps]),entry.hash,'actual board hash '+deal.id);
  let board=deal.initial,cost=0;
  for(const action of deal.winningPath){assert(playerActionAllowed(board,deal,action),deal.id+' player command');const step=independentStep(board,action,deal);assert.equal(step.consumedMoves,1);cost+=step.consumedMoves!;board=step.board;}
  assert.equal(board.phase,'won',deal.id+' finite player certificate');
  const save=freshSave(deal,'rc255-save-'+level);save.attempt.issuance=campaignIssuance(save,campaignDeals[level-1],deal);
  assert.deepEqual(decodeSave(JSON.stringify(save),findDeal).attempt,save.attempt,'canonical save/issuance reload');
  const first=deal.winningPath[0],played=dispatch(save,first,deal);assert(played.accepted);
  assert.deepEqual(decodeSave(JSON.stringify(played.next),findDeal).attempt,played.next.attempt);
  for(const category of new Set(Object.values(deal.cards).filter(c=>!c.leader&&(deal.initial.hitapps?.cards[c.id]?.order??c.rank??0)>0).map(c=>c.category))){
   // Opening authored lessons are preserved; core seeds after L5 are all semantic.
   if(level>5){const order=semanticOrder(deal,category);semantics.push({level,id:deal.id,category,order,registry:deal.orderedSequences?.[category]?.registryId??category});}
  }
  rows.push({level,id:deal.id,difficulty:deal.difficultyTier??'normal',seed:entry.record.seed,penalty:entry.penalty,budget:deal.initial.movesLeft,cost,reserve:board.movesLeft,boardHash:entry.hash,routeHash:authoringHash(deal.winningPath)});
 }
 if(level%40===0)console.log('R255_VERIFY '+JSON.stringify({level,variants:rows.length}));
}
for(let i=0;i<DAILY_CALENDAR.count;i++){
 const day=new Date(Date.parse(DAILY_CALENDAR.first+'T00:00:00Z')+i*86400000).toISOString().slice(0,10);
 const old=dailyForDay(day,2),latest=dailyForDay(day),next=semantic255(latest,i);
 assert.equal(next.initial.movesLeft,latest.initial.movesLeft);assert.equal(hitappsGeometry(next),hitappsGeometry(latest));
 assert.deepEqual(findDeal(old.id),old);let board=next.initial;
 for(const a of next.winningPath){assert(playerActionAllowed(board,next,a));board=independentStep(board,a,next).board;}
 assert.equal(board.phase,'won');assert.deepEqual(findDeal(latest.id),latest);
 for(const category of Object.keys(next.orderedSequences??{}))semanticOrder(next,category);
 daily.push({day,oldId:old.id,newId:latest.id,budget:latest.initial.movesLeft,geometryHash:authoringHash(hitappsGeometry(next)),status:'PLAYER_REPLAY_UNCHANGED_BUDGET'});
}
if(releaseCandidate255)for(const level of [1,2,5,6,80,81,85,101,102,200]){
 const base=campaignDeals[level-1],save=freshSave(base,'transition-'+level);
 save.platform={receipts:[],continueCredits:0,continuedAttempts:[],winsSinceInterstitial:0,lastFullscreenAt:0,completedCampaign:Array.from({length:level-1},(_,n)=>campaignId(n+1))};
 const selected=selectCampaignDeal(save,base);assert.equal(selected.campaignLevel,level);
 assert(level<=5?!selected.id.includes('rc255'):selected.id.includes('rc255'));
 transitions.push({level,id:selected.id,budget:selected.initial.movesLeft,difficulty:selected.difficultyTier??'normal',bonusSlots:selected.bonusSlots,training:selected.training??null});
}
if(releaseCandidate255)for(const base of campaignDeals.filter(d=>(d.campaignLevel??0)>15&&(d.training||c8CoreTeachingLevels.has(d.campaignLevel!)||c8TeachingPresets.some(p=>p.base.id===d.id)))){
 const level=base.campaignLevel!,save=freshSave(base,'retained-mandatory-'+level);
 save.platform={receipts:[],continueCredits:0,continuedAttempts:[],winsSinceInterstitial:0,lastFullscreenAt:0,completedCampaign:Array.from({length:level-1},(_,n)=>campaignId(n+1))};
 const original=c8TeachingPresets.find(p=>p.base.id===base.id)?.deal??base,issued=selectCampaignDeal(save,base);assert.equal(issued.id,original.id,'Exact archived first mandatory lesson identity');assert.equal(issued.initial.movesLeft,findDeal(original.id)!.initial.movesLeft,'Original mandatory lesson budget');
 lessons.push({level,id:issued.id,budget:issued.initial.movesLeft,status:'UNCHANGED_FIRST_MANDATORY_LESSON'});
}
mkdirSync('.recording/issue255',{recursive:true});writeFileSync('.recording/issue255/issuance.json',JSON.stringify({policy:'rc255-v1',active:releaseCandidate255,rows,semantics,daily,transitions,lessons},null,2));
console.log('R255_VERIFY_PASS '+JSON.stringify({variants:rows.length,semanticRows:semantics.length,daily:daily.length,transitions:transitions.length,lessons:lessons.length}));
