import assert from 'node:assert/strict';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { extensionEntries } from '../../src/content/campaign1000';
import { campaignDeals, campaignIssuance, selectCampaignDeal } from '../../src/content/campaign';
import { extensionArtRows, extensionSubjectArt } from '../../src/game/extension1000-art';
import { cardArtwork, extensionReaderArtwork } from '../../src/game/art';
import { cardReader } from '../../src/game/card-reader';
import { dispatch } from '../../src/domain/engine';
import { profileAt } from '../../tests/fixtures/functional-audit-225';
import { observeTreasureSave } from '../../src/domain/events/treasure-settlement';
import { serializeSave } from '../../src/platform/save-undo';
import { decodeSave } from '../../src/platform/storage';
import { findDeal } from '../../src/content/campaign';
import type { Deal, Save } from '../../src/domain/types';

assert.equal(campaignDeals.length,1000);
assert.equal(extensionArtRows.length,26);
const found = new Map(extensionArtRows.map(row=>[row.asset,new Set<number>()]));
const boardHits = new Map(extensionArtRows.map(row=>[row.asset,0]));
const fixtures: { level:number; deal:Deal; save:Save; id:string; artwork:string; presentation:string }[] = [];
const selected = new Set<string>();
const visible = (s:Save) => [...s.attempt.board.tableau.map(p=>p.at(-1)),s.attempt.board.waste.at(-1)];
function prepare(save:Save,deal:Deal) {
  save.settings.sfx=false; save.settings.reducedMotion=true;
  save.dailyReminder={enabled:false,time:'19:00',invited:true,entryAnswered:true};
  save.campaign!.tutorials.push('intro:bonus-foundation','intro:bonus-tableau','learn:covered-waste','learn:ordered','ftue:shuffle-used:r1');
  const treasure=observeTreasureSave(save,Date.now()); if(treasure) treasure.introSeen=true;
  save.attempt.issuance=campaignIssuance(save,campaignDeals[deal.campaignLevel!-1],deal);
  return save;
}
for(let level=201;level<=1000;level++) {
  for(const {deal} of extensionEntries(level).filter(entry=>entry.profile==='standard')) {
    for(const card of Object.values(deal.cards)) {
      const row=extensionArtRows.find(r=>r.category===card.category&&r.text===card.text&&!card.leader);
      if(!row) continue;
      const path='art/extension1000-r2/'+row.asset+'.svg';
      assert(existsSync('public/'+path),path);
      found.get(row.asset)!.add(level);
      assert.equal(extensionSubjectArt(card),path);
      assert.equal(extensionReaderArtwork(card),path);
      const art=cardArtwork(card,deal);
      if(row.presentation==='reader') assert.equal(art,undefined,'ambiguous board image '+row.asset);
      else if(art===path) boardHits.set(row.asset,boardHits.get(row.asset)!+1);
      const reader=cardReader(card,deal,deal.initial);
      assert.equal(reader.title,card.text); assert(reader.description?.includes(card.explanation));
      if(selected.has(row.category)||(row.presentation==='board'&&art!==path))continue;
      let save=prepare(profileAt(deal,'art-'+level),deal);
      for(let n=0;n<=deal.winningPath.length;n++) {
        if(visible(save).includes(card.id)) {
          fixtures.push({level,deal,save,id:card.id,artwork:path,presentation:row.presentation});
          selected.add(row.category); break;
        }
        if(n===deal.winningPath.length)break;
        const result=dispatch(save,deal.winningPath[n],deal);
        assert(result.accepted,result.reason ?? 'dispatch rejected'); save=result.next;
      }
    }
  }
}
for(const row of extensionArtRows){
  assert.deepEqual([...found.get(row.asset)!].sort((a,b)=>a-b),row.affectedLevels,row.asset);
  if(row.presentation==='board')assert(boardHits.get(row.asset)!>0,'no board illustration '+row.asset);
}
assert.equal(fixtures.length,10,'one real reader fixture per category');
const boundaries=[200,999,1000].map(level=>{
  const base=campaignDeals[level-1],deal=selectCampaignDeal(profileAt(base),base);
  let save=prepare(profileAt(deal,'boundary-'+level),deal);
  for(const command of deal.winningPath){const result=dispatch(save,command,deal);assert(result.accepted,result.reason ?? 'dispatch rejected');save=result.next;}
  assert.equal(save.attempt.board.phase,'won');
  assert.equal(decodeSave(serializeSave(save),findDeal).attempt.dealId,deal.id);
  return {level,save};
});
mkdirSync('.recording/campaign1000-art',{recursive:true});
writeFileSync('.recording/campaign1000-art/fixtures.json',JSON.stringify({fixtures,boundaries,assets:extensionArtRows.map(row=>'art/extension1000-r2/'+row.asset+'.svg')}));
const report={levels:800,illustrations:26,categories:selected.size,boardHits:Object.fromEntries(boardHits),boundaryFixtures:boundaries.map(b=>b.level)};
writeFileSync('.recording/campaign1000-art/report.json',JSON.stringify(report,null,2)+'\n');
console.log('CAMPAIGN1000_ART_OK '+JSON.stringify(report));
