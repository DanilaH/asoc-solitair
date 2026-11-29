import data from './meta253-semantic-bank';
import type { Deal } from '../domain/types';
import { unpackMetaDeal,type PackedMetaDeal } from './campaign-meta-pack';
import { bindCampaignCore } from './campaign-core-stage1';
type Set={template:Deal;entries:PackedMetaDeal[]};
const sets=JSON.parse(data) as {campaign:Record<string,Set>;daily:Record<string,Set>};
const cores=new Map<number,ReturnType<typeof bindCampaignCore>>();
export function semanticExtendedCore(level:number){
  const set=sets.campaign[String(level-81)];if(!set)return;
  let core=cores.get(level);
  if(!core){core=bindCampaignCore(new Map([[set.template.id,set.template]]),new Map(),set.entries.map(row=>unpackMetaDeal(row,set.template)));cores.set(level,core);}
  return core;
}
export function semanticDailySet(index:number){return sets.daily[String(index)];}
