import assert from 'node:assert/strict';
import { mkdirSync,writeFileSync } from 'node:fs';
import { campaignDeals, campaignIssuance, findDeal } from '../../src/content/campaign';
import { extensionId } from '../../src/content/campaign1000-codec';
import { dispatch } from '../../src/domain/engine';
import { profileAt } from '../../tests/fixtures/functional-audit-225';
import { observeTreasureSave } from '../../src/domain/events/treasure-settlement';
import type { Deal, Save } from '../../src/domain/types';
function prepare(deal:Deal,label:string):Save {
  const save=profileAt(deal,label);
  save.settings.sfx=false;save.settings.reducedMotion=true;
  save.dailyReminder={enabled:false,time:'19:00',invited:true,entryAnswered:true};
  save.campaign!.tutorials.push('intro:bonus-foundation','intro:bonus-tableau','learn:covered-waste','learn:ordered','ftue:shuffle-used:r1');
  const treasure=observeTreasureSave(save,Date.now());if(treasure)treasure.introSeen=true;
  save.attempt.issuance=campaignIssuance(save,campaignDeals[603],deal);
  return save;
}
const deals=[20321900,20321611].map(seed=>findDeal(extensionId(604,seed,'standard','r2'))!);
assert(deals.every(Boolean));
const boards=deals.map((deal,i)=>{
  let save=prepare(deal,'release-finish-'+i);
  const result=dispatch(save,deal.winningPath[0],deal);assert(result.accepted,result.reason??'first move rejected');save=result.next;
  assert(save.attempt.undo.length>0);assert.equal(save.attempt.board.phase,'playing');
  return {deal,save,label:i===0?'current':'retired'};
});
const wallet=prepare(deals[0],'release-finish-low-wallet');
wallet.profile.coins=0;wallet.profile.hints=0;wallet.profile.undos=0;
wallet.meta!.winStreak={version:1,earned:2,claimed:0,progress:0};
mkdirSync('.recording/release-finish',{recursive:true});
writeFileSync('.recording/release-finish/fixtures.json',JSON.stringify({wallet,boards}));
