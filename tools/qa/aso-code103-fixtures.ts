/** Capture-only fixture selection: exact Code103 engine, normal wallet, certified routes. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { campaignDeals, campaignIssuance, selectCampaignDeal } from '../../src/content/campaign';
import { profileAt } from '../../tests/fixtures/functional-audit-225';
import { dispatch, sourceCards } from '../../src/domain/engine';
import { observeTreasureSave } from '../../src/domain/events/treasure-settlement';
import type { Deal, Save, BoardCommand } from '../../src/domain/types';

const now = Date.UTC(2026,11,29,12);
type Shot = {id:string;level:number;prefix:number;save:Save;deal:Deal;score:number;visible:string[];images:number;next:BoardCommand;source:string;target:string};
const shots:Shot[] = [];
const report:unknown[] = [];
let victory:Shot|undefined;
let retention:Save|undefined;

function prepare(deal:Deal, base:Deal, level:number) {
  const save = profileAt(deal,'aso103-'+level);
  save.settings.sfx = false;
  save.settings.reducedMotion = true;
  save.dailyReminder = {enabled:false,time:'19:00',invited:true,entryAnswered:true};
  save.campaign!.tutorials.push('intro:bonus-foundation','intro:bonus-tableau','learn:category','learn:match','learn:stock','learn:covered-waste','learn:ordered','hint-demo','undo-used','joker-used','ftue:shuffle-used:r1');
  const treasure = observeTreasureSave(save,now); if(treasure) treasure.introSeen = true;
  save.attempt.issuance = campaignIssuance(save,base,deal);
  return save;
}
for(const level of [4,6,7,10,82]) {
  try {
    const base=campaignDeals[level-1];
    const deal=selectCampaignDeal(profileAt(base,'aso103-select-'+level),base);
    if(!deal || deal.campaignLevel!==level) throw Error('Unexpected level');
    let save=prepare(deal,base,level);
    if(level===10) retention=structuredClone(save);
    const candidates:Shot[]=[];
    for(let prefix=0;prefix<deal.winningPath.length;prefix++) {
      const b=save.attempt.board,next=deal.winningPath[prefix];
      if(b.phase!=='playing')break;
      const ids=[...b.tableau.flatMap(p=>p.length?[p.at(-1)!]:[]),...b.foundations.flatMap(p=>p.length?[p.at(-1)!]:[]),...b.waste.slice(-3)].filter(id=>deal.cards[id]);
      const images=ids.filter(id=>Boolean(deal.cards[id].image)).length;
      const visible=ids.map(id=>deal.cards[id].text);
      const source=next.type==='transfer' ? deal.cards[sourceCards(b,next.from,deal,next.root).at(-1)!] : undefined;
      const target=next.type==='transfer' && next.to.kind==='foundation' ? deal.cards[b.foundations[next.to.index]?.[0]] : undefined;
      const semantic = source?.image && /яблок/i.test(source.text) && /фрукт/i.test(target?.text??'')?1500:source?.image && /св[её]кл/i.test(source.text)&&/овощ/i.test(target?.text??'')?1000:0;
      const matching=Boolean(source&&target&&next.type==='transfer'&&next.to.kind==='foundation'&&b.foundations[next.to.index]?.length);
      const shot:Shot={id:'L'+level+'-p'+prefix,level,prefix,save:structuredClone(save),deal,score:semantic+3*b.foundations.filter(p=>p.length).length+2*ids.length+3*images+ids.filter(id=>deal.cards[id].text.length<=12).length,visible,images,next,source:source?.text??'',target:target?.text??''};
      if(prefix>0&&matching)candidates.push(shot);
      if(level===10&&prefix===deal.winningPath.length-1)victory=shot;
      const result=dispatch(save,next,deal);
      if(!result.accepted)throw Error('certified route rejected at '+prefix+': '+result.reason);
      save=result.next;
    }
    if(save.attempt.board.phase!=='won')throw Error('certified route did not finish');
    candidates.sort((a,b)=>b.score-a.score||a.prefix-b.prefix);
    if(candidates[0])shots.push(candidates[0]);
    report.push({level,dealId:deal.id,candidates:candidates.length,chosen:candidates[0]?.id,source:candidates[0]?.source,target:candidates[0]?.target});
  } catch(error){report.push({level,error:String(error)});}
}
if(!shots.length||!victory||!retention)throw Error('Missing certified gallery scenes');
mkdirSync('.recording/aso-code103',{recursive:true});
writeFileSync('.recording/aso-code103/fixtures.json',JSON.stringify({now,shots,victory,retention}));
writeFileSync('.recording/aso-code103/selection.json',JSON.stringify({report,authority:'TEST_ONLY: previous-level completion markers from existing profileAt; no manually assigned wallet/reward amounts; boards are winning-path dispatch prefixes',shots:shots.map(({save,deal,...r})=>({...r,dealId:deal.id,coins:save.profile.coins})),victory:{id:victory.id,dealId:victory.deal.id,prefix:victory.prefix,coins:victory.save.profile.coins}},null,2));
console.log('ASO103_SELECTION '+JSON.stringify(report));
