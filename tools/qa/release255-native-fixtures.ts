/** Offline CI-only canonical saves. Never imported by the application or copied to dist. */
import {mkdirSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {campaignDeals,archivedCampaignCore,campaignIssuance,findDeal,selectCampaignDeal} from '../../src/content/campaign';
import {release255Core} from '../../src/content/release255';
import {playtestCore} from '../../src/content/campaign-playtest';
import {dailyForDay} from '../../src/content/daily';
import {freshSave,dispatch} from '../../src/domain/engine';
import {profileAt} from '../../tests/fixtures/functional-audit-225';
import {decodeSave} from '../../src/platform/storage';
import {orderedFixture} from '../../tests/fixtures/release255-ordered';
import {applyBoard} from '../../src/domain/engine';
import {openDailyBonusRound, revealDailyBonusCard} from '../../src/domain/events/daily-bonus';
import {observeTreasureSave} from '../../src/domain/events/treasure-settlement';
import type {Deal} from '../../src/domain/types';
const fixtureTime=Date.UTC(2026,11,4,12);
const a=playtestCore(81,'azur21-v1',25)!,aEntry=a.byLevel.get(81)!.find(e=>e.penalty===0)!;
const oldA=a.byId.get(aEntry.deal.id+'-m1')!.deal;
const ordinary=archivedCampaignCore(81),oEntry=ordinary.byLevel.get(81)!.find(e=>e.penalty===0)!;
const oldOrdinary=ordinary.byId.get(oEntry.deal.id+'-m1')!.deal;
function canonical(deal:Deal){
 const save=profileAt(deal,'r255-native-'+createHash('sha256').update(deal.id).digest('hex').slice(0,20));save.profile.coins=1234;save.profile.hints=3;save.profile.undos=5;
 save.settings.reducedMotion=false;save.settings.deckPosition='top';save.settings.deckSide='right';
 save.campaign!.tutorials.push('intro:bonus-tableau','intro:bonus-foundation','learn:covered-waste','learn:ordered','learn:keys','learn:frozen','learn:bound','learn:picture','ftue:shuffle-used:r1');
 save.attempt.teachingAds={version:1,ordinary:2};
 save.attempt.issuance=campaignIssuance(save,campaignDeals[deal.campaignLevel!-1],deal);
 const daily=dailyForDay('2026-11-29',2);let parked=freshSave(daily,'r255-parked-daily');
 const action=daily.winningPath[0];parked=dispatch(parked,action,daily).next;
 save.parked={daily:{...parked.attempt,daily:{dayId:daily.daily!.dayId,contentVersion:daily.daily!.contentVersion}}};
 decodeSave(JSON.stringify(save),findDeal);return save;
}
const ordinarySave=canonical(oldOrdinary),azurSave=canonical(oldA);
const rc=release255Core(81,ordinary),rcEntry=rc.byLevel.get(81)!.find(e=>e.penalty===0)!;
const sdkSave=canonical(rc.byId.get(rcEntry.deal.id+'-m1')!.deal);
const sdkTreasure=observeTreasureSave(sdkSave,fixtureTime);if(sdkTreasure)sdkTreasure.introSeen=true;
const rc6=release255Core(6,archivedCampaignCore(6));
const rc6Entry=rc6.byLevel.get(6)!.find(e=>e.penalty===0)!;
const heritageUpgrade=canonical(rc6.byId.get(rc6Entry.deal.id+'-m1')!.deal);
heritageUpgrade.platform!.receipts.push('heritage-upgrade-retained-receipt');
heritageUpgrade.settings.sfx=false;
const code84Upgrade=structuredClone(heritageUpgrade);
code84Upgrade.platform!.receipts.push('code84-settled-receipt');
code84Upgrade.platform!.bonusSlotCredits={ version:1, foundation:1, tableau:2 };
const bonusTime=fixtureTime;
const pendingBonus=openDailyBonusRound(code84Upgrade,bonusTime,'code84-bonus',()=>0,'azur-compiled-r1')!;
for(let slot=0;slot<pendingBonus.slots.length&&pendingBonus.won===undefined;slot++)
 revealDailyBonusCard(code84Upgrade,pendingBonus.roundId,slot,bonusTime);
const code84Treasure=observeTreasureSave(code84Upgrade,fixtureTime);if(code84Treasure)code84Treasure.introSeen=true;
decodeSave(JSON.stringify(code84Upgrade),findDeal);
const upgradeBase=campaignDeals[5];
const code85Deal=selectCampaignDeal(profileAt(upgradeBase),upgradeBase);
const code85Upgrade=canonical(code85Deal);
code85Upgrade.dailyBonus=structuredClone(code84Upgrade.dailyBonus);
code85Upgrade.platform!.receipts.push('code85-settled-receipt');
code85Upgrade.platform!.bonusSlotCredits={ version:1, foundation:1, tableau:2 };
const code85Treasure=observeTreasureSave(code85Upgrade,fixtureTime);if(code85Treasure)code85Treasure.introSeen=true;
decodeSave(JSON.stringify(code85Upgrade),findDeal);
const code86Base=campaignDeals[8];
const code86Upgrade=canonical(selectCampaignDeal(profileAt(code86Base),code86Base));
code86Upgrade.dailyBonus=structuredClone(code85Upgrade.dailyBonus);
code86Upgrade.platform!.receipts.push('code86-settled-receipt');
code86Upgrade.platform!.bonusSlotCredits=structuredClone(code85Upgrade.platform!.bonusSlotCredits);
code86Upgrade.settings.palette='green';
code86Upgrade.settings.cardBack='classic';
decodeSave(JSON.stringify(code86Upgrade),findDeal);
const code87Upgrade=structuredClone(code86Upgrade);
code87Upgrade.settings.cozyCosmetic='linen';
code87Upgrade.platform!.receipts.push('code87-settled-receipt');
const code87Treasure=observeTreasureSave(code87Upgrade,fixtureTime);if(code87Treasure)code87Treasure.introSeen=true;
decodeSave(JSON.stringify(code87Upgrade),findDeal);
const ordered=[2,3,4,5].map(size=>{
 const item=orderedFixture(size),save=canonical(item.deal);save.attempt.board=structuredClone(item.board);
 decodeSave(JSON.stringify(save),findDeal);
 const full=applyBoard(item.board,item.full,item.deal),front=applyBoard(item.board,item.front,item.deal);
 if(typeof full==='string'||typeof front==='string')throw Error('Canonical native ordered action unavailable');
 return {save,ids:item.ids,full:item.full,front:item.front,afterFull:full.board,afterFront:front.board};
});
const albumEntry=release255Core(10,archivedCampaignCore(10)).byLevel.get(10)!.find(row=>row.penalty===0)!;
const albumDeal=findDeal(albumEntry.deal.id+'-m1')!;
let nearAlbum=canonical(albumDeal);
const lastAlbumMove=albumDeal.winningPath.length-1;
for (const action of albumDeal.winningPath.slice(0,lastAlbumMove)) {
 const result=dispatch(nearAlbum,action,albumDeal);
 if(!result.accepted)throw Error('Invalid collection fixture route');
 nearAlbum=result.next;
}
if(nearAlbum.attempt.board.phase!=='playing')throw Error('Collection fixture must end before the last move');
nearAlbum.attempt.telemetry={started:true,finished:false,activeMs:1000};
decodeSave(JSON.stringify(nearAlbum),findDeal);
const output={collection235:{save:nearAlbum,lastMove:lastAlbumMove},version:1,head:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),authority:'CI_ONLY_CANONICAL_NATIVE_STORAGE_FIXTURE_NOT_SHIPPED',
 oldVersion:62,ordinary:{packageId:'com.danilah.asocsolitair.debug',save:ordinarySave},
 azur:{packageId:'com.danilah.asocsolitair.debug.azur',save:azurSave},
 heritage:{packageId:'com.danilah.asocsolitair.debug.rc',save:heritageUpgrade},
 code84:{packageId:'com.danilah.asocsolitair.debug.rc',save:code84Upgrade},
 code85:{packageId:'com.danilah.asocsolitair.debug.rc',save:code85Upgrade},
 code86:{packageId:'com.danilah.asocsolitair.debug.rc',save:code86Upgrade},
 code87:{packageId:'com.danilah.asocsolitair.debug.rc',save:code87Upgrade},
 code88:{packageId:'com.danilah.asocsolitair.debug.rc',save:structuredClone(code87Upgrade)},
 sdk:{packageId:'com.danilah.asocsolitair.debug.rc',save:sdkSave},ordered,freshL1:{completed:0,coins:100,level:1,baseId:campaignDeals[0].id}};
mkdirSync('.recording/issue255',{recursive:true});writeFileSync('.recording/issue255/native-fixtures.json',JSON.stringify(output,null,2));
console.log('R255_NATIVE_FIXTURES '+JSON.stringify({head:output.head,ordinary:oldOrdinary.id,azur:oldA.id,parked:azurSave.parked?.daily?.dealId,shipped:false}));
