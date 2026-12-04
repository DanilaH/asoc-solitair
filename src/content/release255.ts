import admissionData from './release255-admission';
import {playtestLatestCore} from './campaign-playtest';
import type {bindCampaignCore} from './campaign-core-stage1';
import {semantic255} from './semantic255';
import type {BoardCommand,Deal} from '../domain/types';
import {ACCEPTED_GAMEPLAY_267,RC255_POLICY} from '../config/release-candidate';
import {CAMPAIGN_CURRICULUM} from '../domain/campaign-curriculum';
type Bank=ReturnType<typeof bindCampaignCore>;
interface Admission {level:number;setId:string;seed:number;baseBudget:number|null;currentBudget:number|null;C:number;cost:number;routeHash:string;inputHash:string;archiveInputHash:string;
 protectedLesson:boolean;path?:BoardCommand[];exception?:string;variants:Record<string,{moves:number|null;hash:string;routeHash:string}>}
let parsedAdmissions:Record<string,Admission>|undefined;
const admissions=()=>parsedAdmissions??=JSON.parse(admissionData).entries as Record<string,Admission>;
const cache=new Map<number,Bank>();
const issue267Cache=new Map<number,Bank>();
export const rc255DealId=(id:string)=>id.replace(/(-m1)?$/,`-${RC255_POLICY}$1`);
export const rc255SourceId=(id:string)=>id.replace(/-rc255-v1(?=-m1$|$)/,'');
export const issue267DealId=(id:string)=>id.includes(`-${RC255_POLICY}`)
 ? id.replace(`-${RC255_POLICY}`,`-${ACCEPTED_GAMEPLAY_267}`)
 : id.replace(/(-m1)?$/,`-${ACCEPTED_GAMEPLAY_267}$1`);
export function release255Core(level:number,ordinary:Bank):Bank {
 const cached=cache.get(level);if(cached)return cached;
 const source=level>=81&&level<=101?playtestLatestCore(level,'azur21-v1',15)!:ordinary;
 const rotationControl=level>=81&&level<=101?playtestLatestCore(level,'azur21-v1',25):undefined;
 // Exact opening definitions and authored lessons retain their identities and limits.
 if(level<=5)return source;
 const byId:Bank['byId']=new Map(),byLevel:Bank['byLevel']=new Map();
 for(const entry of source.byId.values()){
  if(entry.deal.campaignLevel!==level)continue;
  const key=entry.deal.id.replace(/-budget-[mp]\d+(?=-core-stage1-v1)/,'').replace(/-m1$/,'');
  const row=admissions()[key],variant=row?.variants[String(entry.penalty)];
  if(!row||!variant)throw Error('Uncertified RC issuance '+entry.deal.id);
  const rotation=rotationControl?.byLevel.get(level)?.find(e=>e.record.seed===entry.record.seed&&e.penalty===entry.penalty);
  if(rotation&&(rotation.geometry!==entry.geometry||rotation.record.cost!==entry.record.cost))throw Error('RC changed seed geometry/source adaptive cost '+entry.deal.id);
  const labelled=semantic255(entry.deal,level);
  const deal={...labelled,id:rc255DealId(labelled.id),version:labelled.version+1,
   editorialStatus:'rc255-independent-player-certified',
   initial:{...labelled.initial,movesLeft:variant.moves},winningPath:row.path??labelled.winningPath,
   issuance255:{policy:RC255_POLICY,sourceId:labelled.id,baseBudget:row.baseBudget,baselineBudget:row.currentBudget,
    setId:row.setId,C:row.C,cost:row.cost,routeHash:row.routeHash,inputHash:row.inputHash,archiveInputHash:row.archiveInputHash,
    ...(row.exception?{exception:row.exception}:{})}};
  // Keep source certificate/cost intact: the existing adaptive ordering uses it.
  // The RC passport carries the separate, actually replayed player certificate.
  byId.set(deal.id,{...entry,deal,hash:variant.hash,geometryId:rotation?.geometryId??entry.geometryId});
 }
 byLevel.set(level,(source.byLevel.get(level)??[]).map(e=>byId.get(rc255DealId(e.deal.id))!));
 if(!byLevel.get(level)?.length||byLevel.get(level)!.some(e=>!e))throw Error('Incomplete RC seed set L'+level);
 const result={byId,byLevel};cache.set(level,result);if(cache.size>4)cache.delete(cache.keys().next().value!);return result;
}

/**
 * Accepted #267 gameplay definitions. The physical boards and replay receipts are
 * inherited from code84; the new IDs own the curriculum and lesson schedule.
 */
export function release267Core(level:number,ordinary:Bank):Bank {
 const cached=issue267Cache.get(level);if(cached)return cached;
 const source=release255Core(level,ordinary),byId:Bank['byId']=new Map(),byLevel:Bank['byLevel']=new Map();
 const scheduledTraining=new Map<number,Deal['training']>([
  [3,'hint'],[8,'undo'],[13,'joker'],
 ]);
 for(const entry of source.byId.values()){
  if(entry.deal.campaignLevel!==level)continue;
  const training=scheduledTraining.get(level)??(level===4?undefined:entry.deal.training);
  const bonusSlots={
   ...(level>=18&&entry.deal.bonusSlots?.foundation?{foundation:entry.deal.bonusSlots.foundation}:{}),
   ...(level>=22&&entry.deal.bonusSlots?.tableau?{tableau:entry.deal.bonusSlots.tableau}:{}),
  };
  const deal:Deal={...entry.deal,id:issue267DealId(entry.deal.id),version:entry.deal.version+1,
   curriculum:CAMPAIGN_CURRICULUM,training,editorialStatus:'prerelease267-curriculum-on-code84',
   bonusSlots:Object.keys(bonusSlots).length?bonusSlots:undefined,
   randomJokerPreview:level>=44?entry.deal.randomJokerPreview:undefined,
   randomJokerCost:level>=44?entry.deal.randomJokerCost:undefined,
   shufflePolicy:level>=30?entry.deal.shufflePolicy:undefined,
   shuffleCost:level>=30?entry.deal.shuffleCost:undefined,
   recovery:level>=36?entry.deal.recovery:undefined,
   ...(entry.deal.issuance255?{issuance255:{...entry.deal.issuance255,policy:ACCEPTED_GAMEPLAY_267}}:{})};
  byId.set(deal.id,{...entry,deal});
 }
 const issued=(source.byLevel.get(level)??[]).map(entry=>byId.get(issue267DealId(entry.deal.id))!);
 const lessonEligible=level===18?issued.filter(entry=>entry.deal.bonusSlots?.foundation)
  :level===22?issued.filter(entry=>entry.deal.bonusSlots?.tableau):issued;
 byLevel.set(level,lessonEligible.length?lessonEligible:issued);
 if(!byLevel.get(level)?.length||byLevel.get(level)!.some(entry=>!entry))throw Error('Incomplete #267 seed set L'+level);
 const result={byId,byLevel};issue267Cache.set(level,result);
 if(issue267Cache.size>4)issue267Cache.delete(issue267Cache.keys().next().value!);return result;
}
