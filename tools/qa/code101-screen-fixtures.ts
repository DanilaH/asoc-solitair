/** Current consumer fixtures: no QA navigation or runtime product flag changes. */
import assert from 'node:assert/strict';
import { mkdirSync,writeFileSync } from 'node:fs';
import { campaignDeals, campaignIssuance, selectCampaignDeal,findDeal } from '../../src/content/campaign';
import { profileAt } from '../../tests/fixtures/functional-audit-225';
import { observeTreasureSave } from '../../src/domain/events/treasure-settlement';
import { dispatch } from '../../src/domain/engine';
import { extensionId } from '../../src/content/campaign1000-codec';
import { campaignId } from '../../src/domain/progression';
import type { Deal,Save } from '../../src/domain/types';
const now=Date.UTC(2026,11,10,12);
function fixture(level:number,label:string,exact?:Deal){
 const base=campaignDeals[level-1], deal=exact??selectCampaignDeal(profileAt(base),base);
 assert(deal?.campaignLevel===level);
 const save=profileAt(deal,'ui-audit-'+label);
 save.settings.reducedMotion=true;save.settings.sfx=false;
 save.profile.coins=6000;save.profile.hints=3;save.profile.undos=5;
 save.dailyReminder={enabled:false,time:'19:00',invited:true,entryAnswered:true};
 save.campaign!.tutorials.push('intro:bonus-foundation','intro:bonus-tableau','learn:covered-waste','learn:ordered','ftue:shuffle-used:r1');
 save.meta!.winStreak={version:1,earned:2,claimed:0,progress:1};
 save.campaignLives={version:2,remaining:4,observedAt:now,refillAt:now+300000,earnedCredits:0};
 const treasure=observeTreasureSave(save,now); if(treasure)treasure.introSeen=true;
 save.attempt.issuance=campaignIssuance(save,base,deal);
 return {deal,save};
}
const main=fixture(151,'home'); // all five cosmetics unlocked; not a claim of real played history.
const game=fixture(31,'game');
const dense=fixture(604,'dense',findDeal(extensionId(604,20321900,'standard','r2')));
const retired=fixture(604,'retired',findDeal(extensionId(604,20321611,'standard','r2')));
for(const x of [game,dense,retired]){
 const first=dispatch(x.save,x.deal.winningPath[0],x.deal);
 assert(first.accepted,first.reason??'fixture first move'); x.save=first.next;
 assert.equal(x.save.attempt.board.phase,'playing'); assert(x.save.attempt.undo.length);
 x.save.attempt.telemetry={...x.save.attempt.telemetry,started:true,finished:false,activeMs:1500};
}
const loss=fixture(31,'loss');
loss.save.attempt.board.phase='exhausted';loss.save.attempt.board.movesLeft=0;
loss.save.profile.coins=0; // deliberate reachable zero-wallet exhausted state, no claim of real-play loss.
const win=fixture(31,'win');
for(const a of win.deal.winningPath){const step=dispatch(win.save,a,win.deal);assert(step.accepted,step.reason??'winning fixture');win.save=step.next;}
assert.equal(win.save.attempt.board.phase,'won');
assert(win.save.platform!.completedCampaign.includes(campaignId(31)));
mkdirSync('.recording/code101-screen-audit',{recursive:true});
writeFileSync('.recording/code101-screen-audit/fixtures.json',JSON.stringify({now,main,game,dense,retired,loss,win}));
