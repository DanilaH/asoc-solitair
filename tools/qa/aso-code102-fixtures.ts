/** Marketing screenshot selection only. All displayed boards are real winning-path prefixes. */
import { mkdirSync,writeFileSync } from 'node:fs';
import { campaignDeals, campaignIssuance, selectCampaignDeal } from '../../src/content/campaign';
import { profileAt } from '../../tests/fixtures/functional-audit-225';
import { dispatch, sourceCards } from '../../src/domain/engine';
import { observeTreasureSave } from '../../src/domain/events/treasure-settlement';
import type { Deal, Save, BoardCommand } from '../../src/domain/types';
const now=Date.UTC(2026,11,11,12);
type Shot={id:string;level:number;prefix:number;save:Save;deal:Deal;score:number;visible:string[];images:number;next:BoardCommand};
const shots:Shot[]=[];
const report:unknown[]=[];
for (const level of [4,6,7,8,10,13,16,31,82,604]) {
  try {
    const base=campaignDeals[level-1];
    const deal=selectCampaignDeal(profileAt(base,'aso-select-'+level),base);
    if(!deal || deal.campaignLevel!==level) throw Error('unexpected level');
    let save=profileAt(deal,'aso-'+level);
    save.settings.sfx=false; save.settings.reducedMotion=true;
    save.dailyReminder={enabled:false,time:'19:00',invited:true,entryAnswered:true};
    save.campaign!.tutorials.push('intro:bonus-foundation','intro:bonus-tableau','learn:category','learn:match','learn:stock','learn:covered-waste','learn:ordered','hint-demo','undo-used','joker-used','ftue:shuffle-used:r1');
    const treasure=observeTreasureSave(save,now);if(treasure)treasure.introSeen=true;
    save.attempt.issuance=campaignIssuance(save,base,deal);
    const candidates:Shot[]=[];
    for(let prefix=0;prefix<deal.winningPath.length;prefix++){
      const b=save.attempt.board, next=deal.winningPath[prefix];
      if(b.phase!=='playing')break;
      const cards=[...b.tableau.flatMap(p=>p.length?[p.at(-1)!]:[]),...b.foundations.flatMap(p=>p.length?[p.at(-1)!]:[]),...b.waste.slice(-3)].filter(id=>deal.cards[id]);
      const filled=b.foundations.filter(p=>p.length).length;
      const images=cards.filter(id=>Boolean(deal.cards[id].image)).length;
      const matching=next.type==='transfer'&&next.to.kind==='foundation'&&b.foundations[next.to.index]?.length&&sourceCards(b,next.from,deal,next.root).length;
      const short=cards.filter(id=>deal.cards[id].text.length<=12).length;
      if(prefix>0 && matching) candidates.push({id:'L'+level+'-p'+prefix,level,prefix,save:structuredClone(save),deal,score:3*filled+2*cards.length+3*images+short,visible:cards.map(id=>deal.cards[id].text),images,next});
      const result=dispatch(save,next,deal);
      if(!result.accepted){report.push({level,prefix,reason:result.reason});break;}
      save=result.next;
    }
    candidates.sort((a,b)=>b.score-a.score||a.prefix-b.prefix);
    if(candidates[0])shots.push(candidates[0]);
    report.push({level,dealId:deal.id,candidates:candidates.length,chosen:candidates[0]?.id});
  } catch(error){report.push({level,error:String(error)});}
}
if(!shots.length)throw Error('No real replayable marketing boards selected');
mkdirSync('.recording/aso-code102',{recursive:true});
writeFileSync('.recording/aso-code102/fixtures.json',JSON.stringify({now,shots}));
writeFileSync('.recording/aso-code102/selection.json',JSON.stringify({report,shots:shots.map(({save,deal,...r})=>({...r,dealId:deal.id}))},null,2));
console.log('ASO_SELECTION '+JSON.stringify(report));
