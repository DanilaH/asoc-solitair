/** Research #238: Code99, actual-domain full campaign trajectory, not a human or SDK test. Derived from audit-pf253-economy.ts at 29f7c03; deliberately isolated. */
import assert from 'node:assert/strict';
import { playtestReserve } from '../../src/config/campaign-playtest';
import { playtestCore,playtestLatestCore } from '../../src/content/campaign-playtest';
import {acceptedGameplay267 as releaseCandidate255} from '../../src/config/release-candidate';
import { attemptCounts } from '../../src/platform/product-analytics';
import { startCampaignDirector, updateCampaignDirector } from '../../src/domain/campaign-director';
import { CAMPAIGN_CURRICULUM } from '../../src/domain/campaign-curriculum';
import { settledFirstWin } from '../../src/domain/events/ledger';
import { campaign1000Enabled } from '../../src/config/campaign-extension';
import { decodeSave } from '../../src/platform/storage';
import { serializeSave } from '../../src/platform/save-undo';
import { selectCampaignCore } from '../../src/content/campaign-core-stage1';
import { playerActionAllowed } from '../../src/domain/player-actions';
import { isDeepStrictEqual } from 'node:util';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { campaignPlaytest } from '../../src/config/campaign-playtest';
import { M1, E4_M1 } from '../../src/config/economy';
import { M1_VICTORY } from '../../src/domain/azur-victory-reward';
import { releaseProfile } from '../../src/config/profile';
import { campaignDeals, campaignIssuance, selectCampaignDeal as selectLatestCampaignDeal, findDeal } from '../../src/content/campaign';
import { dailyForDay } from '../../src/content/daily';
import { cardsFor, type TopicId } from '../../src/content/topics';
import { applyBoard, assertBoard, dispatch, freshSave, legalCommands } from '../../src/domain/engine';
import { Kind, sourceCard } from '../../src/domain/hitapps-rules';
import { advance } from './gameplay-oracle';
import { dealAzur } from '../content/azur-dealer';
import { findReferenceRoute } from '../../src/domain/ordinary-search';
import { resolveHintRoute } from '../../src/domain/hint';
import { campaignId, completedLevels, dailyModeAvailable, dailyTasksAvailable, helperUnlocked, freeHintDemo } from '../../src/domain/progression';
import { beginDeal } from '../../src/domain/campaign';
import { quoteLayoutRetry, commitAdaptiveRetry } from '../../src/app/campaign-retry';
import { mayStartCampaignAttempt, refreshCampaignLives } from '../../src/domain/campaign-lives';
import { adjustedMoveBudget, futureDifficultyPenalty, recordSourceContinue } from '../../src/domain/difficulty';
import { clearUndo } from '../../src/domain/history';
import { findContinue } from '../../src/domain/continuation';
import { applyReceipt, buyContinue, platformState, purchaseHelper, quoteContinueVideo, cancelContinueVideo } from '../../src/domain/services';
import { claimShopCoins, offerQuote, prepareRewardOffer, retireUnrewardedOffer, selectedWinMultiplier, type OfferPlacement } from '../../src/domain/reward-offers';
import { acceptedTaskSignals, claimTask, claimTaskMilestone, openWeeklyChest, pendingTaskRewards, recordTaskSignal, updatePreviewTasks, type TaskSignal } from '../../src/domain/events/daily-tasks';
import { scheduleCampaignTaskDay } from '../../src/app/campaign-task-day';
import { claimDailyBonus, M2_BONUS_CATALOG, openDailyBonusRound, revealDailyBonusCard } from '../../src/domain/events/daily-bonus';
import { grantShuffleIntro } from '../../src/domain/shuffle-progression';
import { claimWinStreak } from '../../src/domain/events/win-streak';
import { COLLECTION_PRICES, collectionView, recordCollectionWin, settleCollection } from '../../src/domain/events/collection';
import { TREASURE_EPOCH, treasureAction } from '../../src/domain/events/treasure';
import { claimTreasureOnSave, discardTreasureOnSave, observeTreasureSave, reserveTreasureOnSave } from '../../src/domain/events/treasure-settlement';
import { recordFreeCampaignClear } from '../../src/domain/commerce/storefront';
import { switchMode } from '../../src/domain/sessions';
import { restoreCampaignStock, restoreQuote } from '../../src/domain/campaign-recovery';
import { coffeeBlocker, recordCoffeeDisplay, releasePlacementEligible } from '../../src/domain/campaign-advertising';
import { bonusOffer, pilesFor, purchaseBonusSlot } from '../../src/domain/bonus-slots';
import { allowsRandomJoker, buyRandomJokerAccess, findRandomJokerPlacement, placeRandomJokerAt, randomJokerReady, settleRandomJoker } from '../../src/domain/random-joker';
import { canShuffle, commitShuffle, prepareShuffleBoard } from '../../src/domain/proof-shuffle';
import type { Board, BoardCommand, Command, Deal, Save } from '../../src/domain/types';

assert(E4_M1 && releaseProfile?.id==='c8-release-v1');
assert(campaign1000Enabled && releaseCandidate255);
assert.equal(campaignDeals.length,1000);
function selectCampaignDeal(save:Save,base:Deal,previous?:Save['attempt']){
 if(releaseCandidate255)return selectLatestCampaignDeal(save,base,previous);
 const bank=(process.env.R255_STUDY==='1'?playtestLatestCore:playtestCore)(base.campaignLevel??0);
 return bank?selectCampaignCore(bank,save,base,previous,previous?findDeal(previous.dealId):undefined):selectLatestCampaignDeal(save,base,previous);
}
const playerPolicy=process.env.PF253_PLAYER_POLICY==='1';
const currentFamily=releaseCandidate255?'rc255-v1':campaignPlaytest??'current';
const family=process.argv[2]??currentFamily, channel=process.argv[3]??'free';
assert.equal(family,currentFamily);assert(['free','rv','rv-nofill'].includes(channel));
const supply=process.argv[4]??'partial';
const slope=Number(process.argv[5]??5);
assert(['full','partial','no-optional'].includes(supply));assert([2,5].includes(slope));
const voluntary=channel!=='free';
const retentionPolicy=process.env.ISSUE267_RETENTION_POLICY;
const freeEngagement=process.env.ISSUE267_FREE_ENGAGEMENT ?? supply;
assert(retentionPolicy===undefined||retentionPolicy==='m1'||retentionPolicy==='m2');
assert(['full','partial','no-optional'].includes(freeEngagement));
const arm=process.env.BALANCE_ARM??'prefix';
assert(['prefix','none','wallet','wallet-streak','frugal'].includes(arm));
const lastLevel=arm==='prefix'?200:400;
const pace=process.argv[6]??'regular';assert(['regular','rare'].includes(pace));
const entryMode=process.argv[7]??'played-prefix';assert(['played-prefix','test-checkpoint'].includes(entryMode));
const collectionPolicy=process.env.A235_COLLECTION_POLICY;
const treasurePolicy=process.env.TREASURE_R3_POLICY;
const calendarPace=process.env.TREASURE_R3_PACE??'regular';
const calendarDays=Number(process.env.TREASURE_R3_DAYS??84);
const partialTreasureViews=Number(process.env.TREASURE_R3_PARTIAL_VIEWS??2);
if(treasurePolicy){
  assert(collectionPolicy && ['off','free','partial','full','no-fill','wallet'].includes(treasurePolicy));
  assert(['fast','regular','slow','low-play','postgame'].includes(calendarPace));
  assert(Number.isSafeInteger(calendarDays)&&calendarDays>=7&&calendarDays<=366);
  assert(partialTreasureViews===1||partialTreasureViews===2);
}
if(collectionPolicy) {
  assert(['none','partial','immediate'].includes(collectionPolicy));
  assert(releaseCandidate255&&playerPolicy&&(lastLevel===200||lastLevel===400)&&slope===5&&entryMode==='played-prefix');
  if(!retentionPolicy)assert(channel===(supply==='no-optional'?'free':'rv'));
}
// Research-only injection into existing dispatch parameter, preserving M1 offer identity in this model.
const victory={...M1_VICTORY,coinsPerRemainingMove:slope};
const _legacyOutDir=retentionPolicy?`.recording/issue267/economy/${retentionPolicy}-${calendarPace}-${calendarDays}-${channel}-${supply}-${freeEngagement}-${collectionPolicy}-${treasurePolicy}`:treasurePolicy?`.recording/issue266/economy/${calendarPace}-${calendarDays}-${supply}-${collectionPolicy}-${treasurePolicy}`:
 collectionPolicy?`.recording/issue235/economy/${supply}-${collectionPolicy}`:process.env.R255_STUDY==='1'?`.recording/issue255/economy/${family}-${channel}-${supply}-s${slope}-${pace}-${entryMode}`:
 `.recording/issue253/economy/r${playtestReserve}-${playerPolicy?'player':'normative'}/${family}-${channel}-${supply}-s${slope}-${pace}-${entryMode}`;
const prefixDir=process.env.R255_STUDY==='1'?`.recording/issue255/economy-prefix-${family}`:'.recording/issue253/economy-prefix';mkdirSync(prefixDir,{recursive:true});
const prefixFile=`${prefixDir}/${channel}-${supply}-v2${retentionPolicy?'-'+retentionPolicy+'-'+freeEngagement:''}.json`;
const outDir=`.recording/campaign1000-balance-economy/${arm}`;
assert(retentionPolicy==='m2'&&collectionPolicy&&treasurePolicy&&calendarDays===366&&calendarPace==='regular'&&entryMode==='played-prefix'&&slope===5&&playerPolicy);
mkdirSync(outDir,{recursive:true});
const head=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const DAY=86400000,start=treasurePolicy?TREASURE_EPOCH+12*60*60*1000:Date.UTC(2026,10,28,12);
const stats:Record<string,number>={};
const money:Record<string,number>={};
const grantSources:Record<string,number>={};
const bump=(k:string,n=1)=>{stats[k]=(stats[k]??0)+n;};
function rng(seed:number){let x=seed>>>0;return (n:number)=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return Math.floor(x/4294967296*n);};}
function replay(b:Board,path:readonly BoardCommand[],d:Deal){for(const a of path){const o=advance(b,a,d);if(!o)return; b=o;}return b;}
function certify(d:Deal){assertBoard(d.initial,d);const result=replay(d.initial,d.winningPath,d);assert.equal(result?.phase,'won',d.id);return (d.initial.movesLeft??0)-(result?.movesLeft??0);}
const size=(d:Deal)=>d.initial.stock.length+d.initial.tableau.flat().length;
const groups=(d:Deal)=>Object.values(d.cards).filter(c=>c.leader).length;

const hash=(x:unknown)=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
function geometry(d:Deal){return hash([d.initial.tableau,d.initial.stock,d.initial.foundations,d.initial.faceUp,d.initial.hitapps]);}
function populationKey(d:Deal){return hash(Object.values(d.cards).filter(c=>c.leader).map(c=>c.category).sort());}
let save=freshSave(campaignDeals[0],'initial');
let minWallet=save.profile.coins,minWalletLate=Infinity,minWalletExtension=Infinity,levelInProgress=0;
let current:Deal=campaignDeals[0], now=start, launchedAt=start, dayIndex=0, dayWins=0, lastDay=-1, nextId=0, adSequence=0, retryAfter=0;
const id=(label:string)=>'study3-'+label+'-'+(++nextId);
const utc=()=>new Date(now).toISOString().slice(0,10);
const account=(label:string,before:number)=>{
  const delta=save.profile.coins-before;
  if(delta)money[label]=(money[label]??0)+delta;
  assert(Number.isSafeInteger(save.profile.coins)&&save.profile.coins>=0,label+' wallet');
  minWallet=Math.min(minWallet,save.profile.coins);
  if(levelInProgress>=81)minWalletLate=Math.min(minWalletLate,save.profile.coins);
  if(levelInProgress>=201)minWalletExtension=Math.min(minWalletExtension,save.profile.coins);
};
function syncTasks(){
  if(!dailyTasksAvailable(save))return;
  if (retentionPolicy === 'm2') scheduleCampaignTaskDay(save, now);
  else updatePreviewTasks(save, now);
  recordTaskSignal(save,now,{id:'login',kind:'DailyLogin',channel:'login',amount:1});
  grantShuffleIntro(save);
}
function signal(kind:TaskSignal['kind'],channel:TaskSignal['channel'],amount=1,signalId=id('task')){
  if(dailyTasksAvailable(save)){syncTasks();recordTaskSignal(save,now,{id:signalId,kind,channel,amount});}
}
function collectTasks(){
  if(freeEngagement==='no-optional'||freeEngagement==='partial'&&dayIndex%3!==0||!dailyTasksAvailable(save))return;
  syncTasks();
  // Claims may unlock a milestone; scan again, never fabricate a claim.
  for(let pass=0;pass<3;pass++)for(const row of pendingTaskRewards(save)){
    const before=save.profile.coins;
    if(row.kind==='task')claimTask(save,row.utc,row.id);else claimTaskMilestone(save,row.weekStart,row.id);
    account('tasks',before);
  }
  for(const key of save.dailyTasks?.inventory.chestKeys.slice()??[]){
    const before=save.profile.coins;openWeeklyChest(save,key);account('weekly-chests',before);
  }
}
function collectFree(){
  const diagnosticWallet=levelInProgress>=201&&(arm==='wallet'||arm==='wallet-streak');
  if(diagnosticWallet ? dayIndex%2!==0 : freeEngagement==='no-optional'||freeEngagement==='partial'&&dayIndex%2!==0)return;
  const before=save.profile.coins;
  if(claimShopCoins(save,current,now,true)){account('free-wallet',before);signal('EarnCoins','wallet',save.profile.coins-before);}
}
function collectBonus(){
  if(freeEngagement==='no-optional'||freeEngagement==='partial'&&dayIndex%2!==0)return;
  const round=openDailyBonusRound(save,now,id('bonus'),rng(238031+dayIndex),retentionPolicy==='m2'?M2_BONUS_CATALOG:'azur-compiled-r1');
  if(!round||round.claimed)return;
  for(let i=0;i<12&&round.won===undefined;i++)if(!round.revealed.includes(i))revealDailyBonusCard(save,round.roundId,i,now);
  const before=save.profile.coins;
  if(claimDailyBonus(save,round.roundId,now)){
    account('daily-bonus',before);signal('CollectDailyBonuses','daily-bonus',1,'bonus:'+round.roundId);
    bump('daily-bonus-claims');
  }
}
function claimStreak(){
  if(freeEngagement==='no-optional'&&!(arm==='wallet-streak'&&levelInProgress>=201))return;
  const before=save.profile.coins;claimWinStreak(save,save.meta?.winStreak?.claimed??0);account('win-streak',before);
}
function collectGallery(level:number){
  if(!collectionPolicy||collectionPolicy==='none')return;
  let fragments=collectionPolicy==='immediate'?Infinity:level%2===0?1:0;
  while(true){
    const view=collectionView(save);
    if(view.claim){
      const coins=save.profile.coins,hints=save.profile.hints;
      assert(settleCollection(save,view.claim));
      account('collection',coins);
      bump('collection:claim:'+view.claim.kind);
      bump('collection:hints',save.profile.hints-hints);
      continue;
    }
    if(!view.readyToSpend||!view.picture||!fragments)return;
    const next=COLLECTION_PRICES.findIndex((price,index)=>price<=view.balance&&!(view.mask&1<<index));
    assert(next>=0);
    assert(settleCollection(save,{kind:'fragment',id:view.picture.id,part:next}));
    bump('collection:fragments');
    fragments--;
  }
}
function modeledFill(label:string){
  bump('ad-request:'+label);
  // Explicit scenario, deterministic 75% fill/earn, not empirical or actual SDK.
  const shown=channel!=='rv-nofill'&&(supply==='full'||(++adSequence)%4!==0);
  if(shown){bump('hypothetical-shown:'+label);platformState(save).lastFullscreenAt=now;now+=25000;}
  else{bump('hypothetical-no-fill:'+label);retryAfter=now+30000;}
  return shown;
}
const earnedTreasureByWeek=new Map<number,number>();
const treasureSupply={coins:0,hints:0,undos:0,jokers:0};
let walletControlDay=-1;
function collectTreasure(){
  if(!treasurePolicy||treasurePolicy==='off')return;
  if(treasurePolicy==='wallet'){
    if(dayIndex!==walletControlDay&&completedLevels(save)>=15){
      walletControlDay=dayIndex;
      rewardedOffer('shop-free-coins');
    }
    return;
  }
  const level=completedLevels(save);
  if(level<15)return;
  while(true){
    const period=observeTreasureSave(save,now)?.current;
    const action=period&&treasureAction(period,now,save.events?.clocks.local??0);
    if(!action)break;
    const before=save.profile.coins;
    if(action.kind==='rewarded'){
      if(treasurePolicy==='free'||now<retryAfter||
        (treasurePolicy==='partial'&&(earnedTreasureByWeek.get(action.origin.start)??0)>=partialTreasureViews))break;
      const opportunity=id('treasure'), placement='treasure-step';
      assert(reserveTreasureOnSave(save,action.origin,opportunity,now));
      bump('ad-request:'+placement);
      if(treasurePolicy==='no-fill'){
        bump('hypothetical-no-fill:'+placement);
        assert(discardTreasureOnSave(save,opportunity));
        retryAfter=now+30000;
        break;
      }
      bump('hypothetical-shown:'+placement);
      platformState(save).lastFullscreenAt=now;
      now+=25000;
      bump('hypothetical-earned:'+placement);
      assert.equal(applyReceipt(save,{schema:1,id:id('treasure-earned'),attempt:opportunity,opportunity,
        dealId:current.id,mode:'campaign',placement},{offerNow:now,deal:current}),'applied');
      bump('committed:'+placement);
      earnedTreasureByWeek.set(action.origin.start,(earnedTreasureByWeek.get(action.origin.start)??0)+1);
    }else{
      assert(claimTreasureOnSave(save,action.origin,now));
      bump('treasure:'+action.kind);
    }
    account('treasure',before);
    for(const key of Object.keys(treasureSupply) as (keyof typeof treasureSupply)[]) treasureSupply[key]+=action.reward[key]??0;
  }
}
function rewardedOffer(kind:OfferPlacement){
  if(!voluntary||now<retryAfter)return false;
  const quote=offerQuote(save,current,kind,now,true);if(!quote)return false;
  bump('opportunity:'+kind);
  const nonce=id('offer'), offer=prepareRewardOffer(save,current,kind,now,nonce,true,true);if(!offer)return false;
  if(!modeledFill(kind)){retireUnrewardedOffer(save,nonce);return false;}
  const before=save.profile.coins;
  applyReceipt(save,{schema:1,id:id('earned'),attempt:nonce,dealId:current.id,mode:'campaign',placement:kind},{offerNow:now,deal:current});
  assert.equal(save.profile.coins-before,quote.amount,'simulated offer settlement');
  account('rv:'+kind,before);bump('hypothetical-earned:'+kind);return true;
}
function rewardedHelper(kind:'hint'|'undo'|'continue'){
  if(!voluntary||now<retryAfter||current.daily)return false;
  if(kind==='continue'&&!quoteContinueVideo(save))return false;
  const a=save.attempt.id, receipt={schema:1 as const,id:id('earned'),attempt:a,dealId:current.id,mode:'campaign' as const,placement:kind};
  bump('opportunity:'+kind);
  if(kind==='continue')recordSourceContinue(save,current);
  if(!modeledFill(kind)){if(kind==='continue')cancelContinueVideo(save,receipt);return false;}
  const before=save.profile.coins, inv=save.profile[kind==='undo'?'undos':'hints'];
  applyReceipt(save,receipt,{deal:current,unrestrictedVideo:true,offerNow:now});
  if(kind==='continue'){assert.equal(save.attempt.board.phase,'playing');attemptCounts(save.attempt).helpers++;}
  else assert(save.profile[kind==='undo'?'undos':'hints']>inv);
  account('rv:'+kind,before);bump('hypothetical-earned:'+kind);return true;
}
function acquire(kind:'hint'|'undo'){
  const field=kind==='hint'?'hints':'undos';
  if(save.profile[field]>0||kind==='hint'&&freeHintDemo(save,current))return true;
  if(arm==='frugal'&&levelInProgress>=201){bump('frugal-skip:'+kind);return false;}
  if(save.profile.coins<M1.helperPrices[kind]&&!current.daily)rewardedOffer('shop-free-coins');
  const before=save.profile.coins;
  if(purchaseHelper(save,kind)){account('buy:'+kind,before);signal('BuyBoosters','wallet');return true;}
  if(rewardedHelper(kind))return true;
  bump('unaffordable:'+kind);return false;
}
function cadence(startOfLevel=false){
  if(now<retryAfter||current.training)return;
  if(current.daily&&startOfLevel)return;
  if(startOfLevel){
    if(releasePlacementEligible(save,current.campaignLevel!,'level-start',now,launchedAt)){
      bump('opportunity:level-start');modeledFill('level-start');
    }
  }else{
    if(!coffeeBlocker(save,current,now,launchedAt,true,true)){
      bump('opportunity:coffee');if(modeledFill('coffee'))recordCoffeeDisplay(save,current);
    }
  }
}
function command(cmd:Command,check=true){
  attemptCounts(save.attempt);
  // Only one-step Undo is used by the policy. Keep last snapshot, not an ever-growing search copy.
  if(cmd.type==='draw'||cmd.type==='recycle'||cmd.type==='transfer')clearUndo(save.attempt);
  const before=save, coins=save.profile.coins;
  const boardCommand=cmd.type==='draw'||cmd.type==='transfer'||cmd.type==='recycle';
  const oracle=boardCommand&&check?advance(save.attempt.board,cmd,current):undefined;
  const result=dispatch(save,cmd,current,utc(),levelInProgress>=81?victory:M1_VICTORY);
  assert(result.accepted,result.reason??'accepted action rejected');
  if(boardCommand&&check)assert(isDeepStrictEqual(result.next.attempt.board,oracle),'oracle '+current.id);
  save=result.next;account((current.daily?'daily:':'campaign:')+cmd.type,coins);
  const counts=attemptCounts(save.attempt);
  if(cmd.type==='transfer')counts.transfers++;
  if(cmd.type==='draw')counts.draws++;
  if(cmd.type==='recycle')counts.recycles++;
  if(cmd.type==='undo'||cmd.type==='place-joker'||result.events.some(e=>e.type==='hint'&&e.reason!=='offered'))counts.helpers++;
  // Same production first-clear director settlement as src/main.ts. A scripted rescue with no
  // actual loss/Continue is marked partial so its artificial confident route cannot raise DDA.
  if(current.curriculum===CAMPAIGN_CURRICULUM&&current.campaignLevel!==undefined&&current.plannedReserve!==undefined&&settledFirstWin(before,save,current)?.mode==='campaign'){
    const oldDirector=save.campaignDirector??startCampaignDirector();
    const guided=Boolean(current.training||current.curriculumLesson)||counts.partial;
    const director=updateCampaignDirector(oldDirector,{level:current.campaignLevel,firstClear:true,mode:'campaign',tier:current.difficultyTier??'normal',guided,actualLosses:save.attempt.director?.previousLosses??0,appliedContinue:Boolean(save.attempt.continued),appliedHelpers:counts.helpers,plannedReserve:current.plannedReserve,remainingMoves:save.attempt.board.movesLeft??-1});
    if(director!==oldDirector){save.campaignDirector=director;bump('director:update');if(director.profile!==oldDirector.profile)bump('director:transition:'+oldDirector.profile+'>'+director.profile);}
    else if(guided)bump('director:guided-skipped');
  }
  if(save.attempt.board.phase==='won'&&before.attempt.board.phase!=='won')for(const grant of save.attempt.payout??[]){
    if(grant.reason==='win'&&save.attempt.victory){
      grantSources['campaign-base']=(grantSources['campaign-base']??0)+save.attempt.victory.tierBase;
      grantSources['remaining-moves']=(grantSources['remaining-moves']??0)+save.attempt.victory.movesBonus;
    }else grantSources[grant.reason]=(grantSources[grant.reason]??0)+grant.coins;
  }
  if(boardCommand){
    bump(current.daily?'daily-actions':'campaign-actions');
    save.attempt.telemetry??={started:true,finished:false,activeMs:0};
    save.attempt.telemetry.started=true;
    save.attempt.telemetry.activeMs+=3000;
    now+=3000;
  }
  assertBoard(save.attempt.board,current);
  if(!current.daily&&before.platform?.completedCampaign.length!==save.platform?.completedCampaign.length&&save.attempt.board.phase==='won'){
    if(collectionPolicy)assert.equal(recordCollectionWin(before,save,current), (current.campaignLevel??0)<=200, 'historical collection grant boundary');
    const c=save.profile.coins;recordFreeCampaignClear(save,now);account('monthly',c);
    bump('base-coins',save.attempt.victory?.tierBase??0);
    bump('move-bonus-coins',save.attempt.victory?.movesBonus??0);
  }
  if(dailyTasksAvailable(save)){
    // day assignment occurs at session/unlock, actual event amounts come from dispatch.
    if(!save.dailyTasks||save.dailyTasks.lastUtc!==utc())syncTasks();
    for(const s of acceptedTaskSignals(before,result,cmd,current))recordTaskSignal(save,now,s);
  }
  if(boardCommand)cadence();
}
function scripted(){
  for(const a of current.winningPath)command(a);
  assert.equal(save.attempt.board.phase,'won','certified fresh attempt '+current.id);
}
function dailySession(){
  if(lastDay===dayIndex)return;lastDay=dayIndex;syncTasks();collectFree();collectBonus();collectTasks();
  if((freeEngagement==='full'||freeEngagement==='partial'&&dayIndex%7===3)&&dailyModeAvailable(save)){
    const campaign=current,daily=dailyForDay(utc());
    switchMode(save,'daily',daily,id('daily'));current=daily;
    scripted();bump('daily-scripted-wins');
    switchMode(save,'campaign',campaign,id('campaign'));current=campaign;
    collectTasks();
  }
}
function nextDay(){
  dayIndex++;dayWins=0;now=start+dayIndex*DAY;launchedAt=now;retryAfter=0;
  refreshCampaignLives(save,now);
}
function select(level:number,_retry:number){
 return selectCampaignDeal(save,campaignDeals[level-1],level===1?undefined:save.attempt);
}
function startLevel(level:number){
  const prev=save.attempt, d=select(level,0);
  beginDeal(save,d,id('level'));current=d;
  save.attempt.issuance=campaignIssuance(save,campaignDeals[level-1],d,level===1?undefined:prev);
  cadence(true);
}
function retryLevel(level:number,retry:number){
  const old=current;
  now+=60000;collectTasks();
  const real=true;
  if(real){
    const q=quoteLayoutRetry(save);
    if(q){
      let r=commitAdaptiveRetry(save,q,id('retry'),now,quoteLayoutRetry);
      if(r==='lives'){now+=300000;bump('life-wait-ms',300000);r=commitAdaptiveRetry(save,q,id('retry'),now,quoteLayoutRetry);}
      assert.equal(r,'started','retry issuance');current=q.selected;bump('layout-retry');return;
    }
  }
  if(!mayStartCampaignAttempt(save,save.attempt,now)){
    now+=300000;bump('life-wait-ms',300000);assert(mayStartCampaignAttempt(save,save.attempt,now));
  }
  if(real){command({type:'restart',attemptId:id('retry')});bump('same-layout-retry');return;}
  // Same-layout restart on proxy: never consume a different level's selected geometry.
  command({type:'restart',attemptId:id('retry')});bump('proxy-same-layout-retry');
}
function visible(b:Board,d:Deal){
  const up=new Set(b.faceUp);
  // Canonicalize equivalent ordinary piles to reject harmless relocation loops.
  const special=Boolean(b.joker||d.lock||d.frozen||d.bound||Object.values(b.hitapps?.cards??{}).some(c=>c.lock||c.ice||c.bound));
  const cols=b.tableau.map(p=>p.map(card=>up.has(card)?card:'?').join(','));
  return JSON.stringify([special?cols:cols.sort(),b.foundations.map(p=>p.join(',')).sort(),b.stock.length,b.waste,
    b.collected.slice().sort(),b.recyclesLeft,b.joker,b.keys,Object.entries(b.hitapps?.cards??{})
      .filter(([id])=>up.has(id)).map(([id,c])=>[id,c.ice,c.bound,c.lock?.collected,c.gold?.health]),b.hitapps?.spent]);
}
const hidden=(b:Board)=>b.tableau.flat().filter(id=>!b.faceUp.includes(id)).length;
const home=(b:Board)=>b.foundations.flat().length+b.collected.length;
function pick(b:Board,d:Deal,seen:Set<string>){
  const options=legalCommands(b,d).filter(a=>!playerPolicy||playerActionAllowed(b,d,a)).flatMap(a=>{
    const r=applyBoard(b,a,d);if(typeof r==='string')return[];
    const next=r.board;
    if(seen.has(visible(next,d)))return[];
    const completion=next.collected.length-b.collected.length,
      progress=home(next)-home(b),reveal=hidden(b)-hidden(next),
      empty=next.tableau.filter(p=>!p.length).length-b.tableau.filter(p=>!p.length).length;
    const merge=a.type==='transfer'&&a.to.kind==='tableau'&&b.tableau[a.to.index].length>0&&a.from.kind==='tableau'&&empty>0;
    const special=r.events.filter(e=>['key','unlock','ice','cut','unbind','assemble'].includes(e.type)).length;
    const foundationWeight=levelInProgress<81?18:levelInProgress%2?35:8;
    const revealWeight=levelInProgress<81?24:levelInProgress%2?12:48;
    const v=next.phase==='won'?1e9:completion*100+progress*foundationWeight+reveal*revealWeight+special*16+empty*5+(merge?8:0)
      +(a.type==='draw'?4:a.type==='recycle'?1:a.type==='transfer'&&a.from.kind==='waste'?2:-4);
    // Reject a non-progressing move to an empty column if it only swaps equivalent piles.
    if(a.type==='transfer'&&a.to.kind==='tableau'&&a.from.kind==='tableau'&&v<0)return[];
    return [{a,v}];
  });
  options.sort((a,b)=>b.v-a.v||JSON.stringify(a.a).localeCompare(JSON.stringify(b.a)));return options[0]?.a;
}
function play():string{
  const seen=new Set<string>();let stall=0,usedHint=false,usedUndo=false,usedSlot=false,askedJoker=false,askedShuffle=false,usedRecovery=false;
  for(let turns=0;turns<500;turns++){
    const b=save.attempt.board;
    if(b.phase==='won')return 'won';
    if(b.phase==='exhausted'){
      if(usedRecovery||save.attempt.continued)return 'exhausted';
      usedRecovery=true;bump('continue-requested');
      const proof=findContinue(save.attempt,current,3000,performance.now()+1400);
      if(proof.status==='PROVEN_RECOVERABLE'){
        assert.equal(replay({...b,movesLeft:10,phase:'playing'},proof.path,current)?.phase,'won','continue oracle');
        bump('continue-proven');
        const old=save.profile.coins, candidate=structuredClone(save);
        recordSourceContinue(candidate,current);
        if(arm==='frugal'&&levelInProgress>=201&&old<1800){bump('frugal-skip:continue');return 'exhausted';}
        if(buyContinue(candidate,{attemptId:candidate.attempt.id,deal:current,path:proof.path})){
          save=candidate;attemptCounts(save.attempt).helpers++;account('buy:continue',old);signal('BuyExtraMoves','continue');bump('continue-coins');seen.clear();continue;
        }
        bump('continue-coins-denied');
      }else bump('continue-unproven');
      if(rewardedHelper('continue')){seen.clear();continue;}
      return 'exhausted';
    }
    seen.add(visible(b,current));
    let a=pick(b,current,seen);
    const trouble=stall>=7||!a||((b.movesLeft??999)<=8&&groups(current)>0);
    if(trouble&&!usedHint&&helperUnlocked(save,'hint',current)){
      usedHint=true;bump('hint-need');
      if(acquire('hint')){
        const ans=resolveHintRoute(b,current,4000);
        if(ans.status==='SOLVED'&&ans.path.length){
          assert.equal(replay(b,ans.path,current)?.phase,'won','hint oracle');
          command({type:'hint',revision:save.revision,action:ans.path[0]});bump('hint-applied');
          if(JSON.stringify(a)!==JSON.stringify(ans.path[0]))bump('hint-changed');
          a=ans.path[0];
        }else bump('hint-unproven');
      }
    }
    if(!a&&!usedUndo&&save.attempt.undo.length&&helperUnlocked(save,'undo',current)){
      usedUndo=true;bump('undo-need');
      if(acquire('undo')){command({type:'undo'});bump('undo-used');stall=0;continue;}
    }
    if(!a){
      const price=restoreQuote(save.attempt,current);
      if(price!==undefined){
        const old=save.profile.coins,oracle=advance({...b,recyclesLeft:1},{type:'recycle'},current);
        if(restoreCampaignStock(save,current,{attemptId:save.attempt.id,revision:save.revision,cost:price})){
          assert(isDeepStrictEqual(save.attempt.board,oracle),'restore oracle');account('stock-restore',old);attemptCounts(save.attempt).helpers++;bump('restore-used');now+=3000;stall=0;continue;
        }bump('restore-denied');
      }
      if(!askedShuffle&&canShuffle(save,current)){
        askedShuffle=true;bump('shuffle-need');
        const seed=(23800+nextId)>>>0, shuffled=prepareShuffleBoard(b,current,seed);
        if(shuffled){
          const proof=resolveHintRoute(shuffled,current,4000);
          if(proof.status==='SOLVED'){
            assert.equal(replay(shuffled,proof.path,current)?.phase,'won','shuffle oracle');
            if(commitShuffle(save,current,{attemptId:save.attempt.id,dealId:current.id,revision:save.revision,board:b,deal:current,seed},proof.path)){
              attemptCounts(save.attempt).helpers++;bump('shuffle-used');seen.clear();stall=0;continue;
            }
          }bump('shuffle-unproven');
        }
      }
      if(!usedSlot){
        usedSlot=true;
        for(const kind of ['foundation','tableau'] as const){
          const offer=bonusOffer(current,kind);
          if(!offer||pilesFor(b,kind).length!==offer.index)continue;
          bump('slot-need:'+kind);const old=save.profile.coins;
          if(purchaseBonusSlot(save,current,save.attempt.id,kind)){account('buy:slot-'+kind,old);attemptCounts(save.attempt).helpers++;bump('slot-used:'+kind);break;}
          else bump('slot-denied:'+kind);
        }
        // openBonusSlot mutates b in place; re-evaluate legal actions on next turn.
        if(pick(save.attempt.board,current,seen))continue;
      }
      if(!askedJoker&&allowsRandomJoker(save.attempt,current)){
        askedJoker=true;bump('joker-need');const old=save.profile.coins;
        if(!randomJokerReady(save,current))buyRandomJokerAccess(save,current,id('joker-right'),now);
        account('buy:random-joker',old);
        if(randomJokerReady(save,current)){
          const placement=findRandomJokerPlacement(save.attempt,current,id('azj').replace('study3-azj','azj'),rng(nextId+238),performance.now()+1200);
          if(placement){
            const board=placeRandomJokerAt(save.attempt,current,placement.column,placement.id);
            assert(board&&replay(board,placement.path,current)?.phase==='won','joker oracle');
            if(settleRandomJoker(save,current,{...placement,attemptId:save.attempt.id,revision:save.revision})){
              attemptCounts(save.attempt).helpers++;bump('joker-used');seen.clear();stall=0;continue;
            }
          }bump('joker-unproven');
        }else bump('joker-denied');
      }
      return 'policy-stuck';
    }
    const before=home(b),closed=hidden(b);
    command(a);const after=save.attempt.board;
    stall=home(after)>before||hidden(after)<closed?0:stall+1;
  }
  return save.attempt.board.phase==='won'?'won':'bound';
}
const rows:Record<string,unknown>[]=[];
process.on('uncaughtException', error=>{writeFileSync(outDir+'/partial.json',JSON.stringify({head,level:levelInProgress,completed:completedLevels(save),wallet:save.profile.coins,stats,money,rows,error:String(error),stack:error.stack},null,2)); console.error(error);process.exit(1);});
let checkpoint:{wallet:number;stats:Record<string,number>;money:Record<string,number>;profile:Save['profile']}|undefined;
let firstLevel=1;
if(arm!=='prefix'){
 const prefix=JSON.parse(readFileSync('.recording/campaign1000-balance-prefix/checkpoint.json','utf8'));
 assert.equal(prefix.head,head);
 save=prefix.save;current=findDeal(save.attempt.dealId)!;
 assert.equal(completedLevels(save),200);assert(current.campaignLevel===200);
 assert.deepEqual(decodeSave(serializeSave(save),findDeal,false).profile,save.profile);
 Object.assign(stats,prefix.stats);Object.assign(money,prefix.money);Object.assign(grantSources,prefix.grantSources);rows.push(...prefix.rows);
 ({now,launchedAt,dayIndex,dayWins,lastDay,nextId,adSequence,retryAfter,minWallet,minWalletLate,checkpoint}=prefix.clock);
 firstLevel=201;
}else if(entryMode==='test-checkpoint'){
 save=freshSave(campaignDeals[0],'checkpoint');platformState(save).completedCampaign=Array.from({length:80},(_,i)=>campaignId(i+1));
 save.profile.rewards=Array.from({length:8},(_,i)=>`milestone:${(i+1)*10}`);
 current=selectCampaignDeal(save,campaignDeals[80]);save.attempt=freshSave(current,'checkpoint').attempt;
 checkpoint={wallet:100,stats:{},money:{},profile:structuredClone(save.profile)};firstLevel=81;
}else if(!collectionPolicy&&existsSync(prefixFile)){
 const prefix=JSON.parse(readFileSync(prefixFile,'utf8'));
 assert.equal(prefix.head,head);save=prefix.save;current=campaignDeals[79];
 Object.assign(stats,prefix.stats);Object.assign(money,prefix.money);Object.assign(grantSources,prefix.grantSources);rows.push(...prefix.rows);
 ({now,launchedAt,dayIndex,dayWins,lastDay,nextId,adSequence,retryAfter,minWallet,checkpoint}=prefix.clock);
 // Restore the exact current definition, never the authored template.
 current=findDeal(save.attempt.dealId)!;
 firstLevel=81;
}
for(let level=firstLevel;level<=lastLevel;level++){
  levelInProgress=level;
  if(treasurePolicy){
    const period=calendarPace==='low-play'?7:1;
    const perDay=calendarPace==='fast'||calendarPace==='postgame'?8:
      calendarPace==='low-play'&&level<=15?15:calendarPace==='slow'||calendarPace==='low-play'?1:3;
    if(dayWins>=perDay){
      if(dayIndex+period>=calendarDays)break;
      for(let day=0;day<period;day++)nextDay();
    }
  }else if(level>=81&&pace==='rare'){nextDay();nextDay();nextDay();}else if(dayWins>=3)nextDay();
  dailySession();
  collectFree();collectBonus();collectTasks();
  collectTreasure();
  const wallet=save.profile.coins, actions=stats['campaign-actions']??0;
  const prePenalty=futureDifficultyPenalty(save);
  if(level>=201)minWalletExtension=Math.min(minWalletExtension,save.profile.coins);
  startLevel(level);
  let status='guided',attempts=1,assisted=false;
  const initialId=current.id, initialBudget=current.initial.movesLeft,initialGeometry=geometry(current),initialPopulation=populationKey(current),initialProfile=current.campaignProfile;
  if(level>=201){assert.equal(initialProfile,(save.campaignDirector??startCampaignDirector()).profile,'first issue DDA profile');bump('first-profile:'+initialProfile);}
  if(level<=15){attemptCounts(save.attempt).partial=true;scripted();}
  else{
    status=play();
    if(status==='won'){bump('first-policy-wins');if(!save.attempt.continued)bump('first-without-continue');}
    else{
      bump('first-policy-fail:'+status);retryLevel(level,1);attempts++;
      status=play();
      if(status==='won')bump('retry-policy-wins');
      else{
        bump('second-policy-fail:'+status);retryLevel(level,2);attempts++;
        if(!(save.attempt.director?.previousLosses??0)&&!save.attempt.continued)attemptCounts(save.attempt).partial=true;
        scripted();assisted=true;bump('scripted-rescues');
      }
    }
  }
  assert.equal(save.attempt.board.phase,'won');assert.equal(completedLevels(save),level);
  collectGallery(level);
  if(level===200&&collectionPolicy==='immediate'){assert.equal(stats['collection:claim:final'],1);assert.equal(money.collection,5500);assert.equal(stats['collection:fragments'],198);}
  if(level>=200&&(level===200||level===201||level%50===0||level===999)){
    const roundTrip=decodeSave(serializeSave(save),findDeal,false);
    assert.equal(completedLevels(roundTrip),level,'completed after serialize');assert.deepEqual(roundTrip.profile,save.profile,'wallet/inventory after serialize');assert.equal(roundTrip.attempt.dealId,save.attempt.dealId);assert.deepEqual(roundTrip.attempt.board,save.attempt.board);assert.deepEqual(roundTrip.campaignDirector,save.campaignDirector);assert.deepEqual(roundTrip.events?.collections,save.events?.collections);bump('save-roundtrip');
  }
  claimStreak();collectTasks();
  collectTreasure();
  if(voluntary&&level>=16&&save.profile.coins<600){
    const offer=selectedWinMultiplier(save,current);if(offer)rewardedOffer(offer);
  }
  dayWins++;
  const reconciled=M1.initialCoins+Object.values(money).reduce((a,b)=>a+b,0);
  assert.equal(save.profile.coins,reconciled,'wallet reconciliation L'+level);
  rows.push({level,day:dayIndex,initialId,initialGeometry,initialPopulation,finalId:current.id,initialBudget,attempts,scripted:level<=15||assisted,
    firstPolicyWin:level>15&&attempts===1,policyWin:level>15&&!assisted,cards:size(current),groups:groups(current),initialProfile,finalProfile:current.campaignProfile,director:save.campaignDirector,phase:save.attempt.board.phase,
    penaltyBefore:prePenalty,penaltyAfter:futureDifficultyPenalty(save),walletBefore:wallet,wallet:save.profile.coins,
    hints:save.profile.hints,undos:save.profile.undos,jokers:save.profile.jokers,shuffles:save.dailyTasks?.inventory.shuffles??0,
    movesBonus:save.attempt.victory?.movesBonus??0,actions:(stats['campaign-actions']??0)-actions,
    lives:save.campaignLives?.remaining??5,sourceOutcome:save.sourceDifficultyHistory?.at(-1),stats:{...stats},
    ...(collectionPolicy&&{collection:{balance:collectionView(save).balance,coins:money.collection??0}})});
  if(level===80){
 checkpoint={wallet:save.profile.coins,stats:{...stats},money:{...money},profile:structuredClone(save.profile)};
 if(!collectionPolicy)writeFileSync(prefixFile,JSON.stringify({head,save,stats,money,grantSources,rows,clock:{now,launchedAt,dayIndex,dayWins,lastDay,nextId,adSequence,retryAfter,minWallet,checkpoint}}));
}
  if(level%10===0||level===1||level===lastLevel){
    writeFileSync(outDir+'/rows.json',JSON.stringify(rows,null,2));
    console.log('PLAYTEST246_ECONOMY_PROGRESS '+JSON.stringify({family,channel,supply,slope,level,wallet:save.profile.coins,firstWins:stats['first-policy-wins']??0,
      retryWins:stats['retry-policy-wins']??0,scriptedRescues:stats['scripted-rescues']??0,penalty:futureDifficultyPenalty(save)}));
  }
}
if(arm==='prefix'){
 assert.equal(completedLevels(save),200);
 mkdirSync('.recording/campaign1000-balance-prefix',{recursive:true});
 writeFileSync('.recording/campaign1000-balance-prefix/checkpoint.json',JSON.stringify({head,save,stats,money,grantSources,rows,clock:{now,launchedAt,dayIndex,dayWins,lastDay,nextId,adSequence,retryAfter,minWallet,minWalletLate,checkpoint}}));
 console.log('BALANCE_PREFIX '+JSON.stringify({head,level:200,wallet:save.profile.coins,profile:save.campaignDirector?.profile,stats}));
 process.exit(0);
}
if(false&&treasurePolicy&&completedLevels(save)===1000){
  while(dayIndex+7<calendarDays){
    for(let day=0;day<7;day++)nextDay();
    dailySession();collectTreasure();
  }
}
if(!treasurePolicy)assert(checkpoint);
assert.equal(completedLevels(save),lastLevel,'incomplete diagnostic trajectory');
if(collectionPolicy==='immediate'&&completedLevels(save)===1000){
  assert.equal(money.collection,5500);assert.equal(stats['collection:hints'],11);
  assert.equal(stats['collection:fragments'],198);assert.equal(stats['collection:claim:final'],1);
}
if(collectionPolicy==='none')assert.equal(money.collection,undefined);
const lateRows=rows.filter(r=>Number(r.level)>=81);
assert.equal(new Set(lateRows.map(r=>r.initialGeometry)).size,lastLevel-80,'nonrepeating first issuance');
const diff=(a:Record<string,number>,b:Record<string,number>)=>Object.fromEntries([...new Set([...Object.keys(a),...Object.keys(b)])].map(k=>[k,(a[k]??0)-(b[k]??0)]));
const extensionRows=rows.filter(r=>Number(r.level)>=201);
assert((stats['director:update']??0)>0,'production DDA settlement never called');
assert.equal(['support','standard','challenge'].reduce((sum,p)=>sum+(stats['first-profile:'+p]??0),0),lastLevel-200);
assert(Object.keys(stats).some(k=>k.startsWith('director:transition:')),'DDA never changed profile in full trajectory; inspect instead of passing');
const wallets=extensionRows.map(r=>Number(r.wallet)).sort((a,b)=>a-b);
const quantile=(p:number)=>wallets[Math.floor(p*(wallets.length-1))];
const result={head,arm,prefixWallet:Number(rows.find(r=>r.level===200)?.wallet),extension:{levels:extensionRows.length,minWalletDuringActions:minWalletExtension,endWalletQuantiles:[0,.1,.25,.5,.75,.9,1].map(p=>({p,wallet:quantile(p)})),netCoins:save.profile.coins-Number(rows.find(r=>r.level===200)?.wallet),firstPolicyWins:extensionRows.filter(r=>r.firstPolicyWin).length,policyWins:extensionRows.filter(r=>r.policyWin).length,scriptedRescues:extensionRows.filter(r=>r.scripted).length},reserve:releaseCandidate255?15:playtestReserve,playerPolicy,scriptedRescues:process.env.R255_STUDY==='1'?'Scripted certified fresh routes, excluded from policy wins and UI/human proof':'Historical engine certificates; never counted as first-policy wins or UI proof',family,channel,supply,slope,pace,entryMode,grantSources,model:process.env.R255_STUDY==='1'?'actual-domain fixed engineering policy across L1–1000 with production first-clear DDA settlement and helper-use counts; identical supply scenarios; family-specific cached prefix, actual payout5; not human play or real SDK fill':'actual-domain, fixed engineering policy; scripted rescues separate; shared cached M1 L1–80 prefix or separate fresh test checkpoint; slope counterfactual only L81–101',levels:completedLevels(save),wallet:save.profile.coins,minWallet,minWalletLate,days:dayIndex+1,
  stats,money,checkpoint,late:{levels:lateRows.length,distinctLayouts:new Set(lateRows.map(r=>r.initialGeometry)).size,distinctPopulations:new Set(lateRows.map(r=>r.initialPopulation)).size,
    ...(checkpoint&&{netCoins:save.profile.coins-checkpoint.wallet,stats:diff(stats,checkpoint.stats),money:diff(money,checkpoint.money)})},
  inventory:{hint:save.profile.hints,undo:save.profile.undos,joker:save.profile.jokers,shuffle:save.dailyTasks?.inventory.shuffles??0},
  counterfactual: slope===2 || pace==='rare',...(collectionPolicy&&{collectionPolicy}),
  ...(retentionPolicy&&{retentionPolicy,freeEngagement}),
  ...(treasurePolicy&&{calendarDays,calendarPace,treasurePolicy,treasureSupply,
    ...(treasurePolicy==='partial'&&{partialTreasureViews}),
    helperSensitivity:[0,.5,.75,1].map(utility=>({utility,faceValue:treasureSupply.coins+utility*
      (treasureSupply.hints*M1.helperPrices.hint+treasureSupply.undos*M1.helperPrices.undo+treasureSupply.jokers*M1.helperPrices.joker)}))})};
writeFileSync(outDir+'/summary.json',JSON.stringify(result,null,2));console.log('PLAYTEST246_ECONOMY_SUMMARY '+JSON.stringify(result));
