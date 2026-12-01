// Actual SDK no-earned transport refusal; based on the accepted f1ff recorder.
// No application/SDK configuration, callbacks, receipts or balances are replaced.
import {androidWebView,nativeTap,nativeTouch} from './pf253-android-webview.mjs';
import {execFileSync,spawn} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const out=process.env.ASOC_NATIVE_OUT??'.recording/pf253-no-reward',pkg=process.env.ASOC_NATIVE_PACKAGE??'com.danilah.asocsolitair.debug.azur';
mkdirSync(out,{recursive:true});
const adb=(...args)=>execFileSync('adb',args,{encoding:'utf8',maxBuffer:32*1024*1024,timeout:30000}).trim();
const rows=[];
const record=(stage,data={})=>{rows.push({stage,time:new Date().toISOString(),...data});writeFileSync(out+'/events.json',JSON.stringify(rows,null,2));};
let logs='',browser,video;
const log=spawn('adb',['logcat','-v','epoch','SolitaireAds:D','AndroidRuntime:E','*:S']);
log.stdout.on('data',data=>{logs+=data;writeFileSync(out+'/logcat.txt',logs);});
const phase=(text,kind,step)=>new RegExp('\\b'+kind+'\\s+\\S+\\s+'+step+'(?:\\s|$)').test(text);
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const screenshot=stage=>writeFileSync(out+'/'+stage+'.png',execFileSync('adb',['exec-out','screencap','-p'],{maxBuffer:32*1024*1024,timeout:30000}));
try{
 adb('shell','monkey','-p',pkg,'-c','android.intent.category.LAUNCHER','1');
 browser=await androidWebView(pkg,record,{outDir:out});
 let page=browser.contexts().flatMap(c=>c.pages()).find(p=>/^https?:\/\/localhost(?:[/:]|$)/.test(p.url()));
 assert(page,'Actual installed localhost WebView missing');
 const native=(method,args={})=>page.evaluate(async({method,args})=>window.Capacitor.nativePromise('SolitaireAds',method,args),{method,args});
 const saved=()=>page.evaluate(async()=>{const {value}=await window.Capacitor.nativePromise('SolitaireStorage','get',{key:'asoc-solitaire.save.v1'});return JSON.parse(value);});
 const capture=async stage=>{record(stage,{status:await native('status'),fullscreen:await native('fullscreenState'),banner:await native('bannerDiagnostics')});screenshot(stage);};
 await page.waitForSelector('#app[data-ready=true]',{timeout:60000});
 if(await page.locator('#home-play').isVisible())await nativeTap(page,'#home-play');
 for(const selector of ['#learn-rule [data-close]','#learn [data-close]'])if(await page.locator(selector).isVisible())await nativeTap(page,selector);
 await nativeTap(page,'#menu');await nativeTap(page,'#helpers-open');
 await capture('online-before');
 adb('shell','svc','wifi','disable');adb('shell','svc','data','disable');
 writeFileSync(out+'/offline-connectivity.txt',adb('shell','dumpsys','connectivity'));
 await pause(3000);
 const offlineStart=logs.length;
 // A creative preloaded online is valid and might display offline. Restart
 // through the installed launcher, preserving the exact saved profile.
 await browser.close();browser=undefined;
 adb('shell','am','force-stop',pkg);
 adb('shell','monkey','-p',pkg,'-c','android.intent.category.LAUNCHER','1');
 browser=await androidWebView(pkg,record,{outDir:out});
 page=browser.contexts().flatMap(c=>c.pages()).find(p=>/^https?:\/\/localhost(?:[/:]|$)/.test(p.url()));
 assert(page);
 await page.waitForSelector('#app[data-ready=true]',{timeout:60000});
 if(await page.locator('#home-play').isVisible())await nativeTap(page,'#home-play');
 await nativeTap(page,'#menu');await nativeTap(page,'#helpers-open');
 const before=await saved();writeFileSync(out+'/before.json',JSON.stringify(before,null,2));
 const pendingBefore=await native('pending');
 video=spawn('adb',['shell','screenrecord','--time-limit','180','/sdcard/pf253-no-reward.mp4']);
 for(let i=0;i<30;i++){try{if(Number(adb('shell','stat','-c','%s','/sdcard/pf253-no-reward.mp4'))>1024)break;}catch{}await pause(500);}
 const start=logs.length;record('actual-rewarded-input',{pendingBefore});
 await nativeTap(page,'#video-hint');
 let idle=false;
 for(let i=0;i<25;i++){
  await pause(1000);
  if(phase(logs.slice(start),'rewarded','show'))throw Error('OBSERVED_CACHED_CREATIVE: offline SDK displayed a real ad; this is not a no-reward proof');
  if(/mCurrentFocus=.*MainActivity/.test(adb('shell','dumpsys','window'))){
   const state=await native('fullscreenState');
   if(state.session==='idle'&&phase(logs.slice(offlineStart),'rewarded','load_error')){idle=true;break;}
  }
 }
 assert(idle,'Actual rewarded SDK load_error and terminal idle not observed within25s');
 await pause(1500);
 const after=await saved(),earned=phase(logs.slice(start),'rewarded','earned');
 writeFileSync(out+'/after-refusal.json',JSON.stringify(after,null,2));
 assert.equal(earned,false,'Unexpected actual earned callback');
 assert.equal(after.profile.hints,before.profile.hints,'No-earned attempt changed hints');
 assert.equal(after.profile.coins,before.profile.coins,'No-earned attempt changed coins');
 assert.deepEqual(after.platform?.receipts??[],before.platform?.receipts??[],'No-earned attempt changed receipt ownership');
 assert.deepEqual(after.attempt.board,before.attempt.board,'Reward load refusal changed board');
 assert.deepEqual(after.attempt.undo,before.attempt.undo,'Reward load refusal changed Undo');
 assert.equal(after.attempt.id,before.attempt.id);assert.equal(after.attempt.dealId,before.attempt.dealId);
 const pendingAfter=await native('pending');assert.deepEqual(pendingAfter,pendingBefore,'No-earned attempt created a native receipt');
 assert(await page.locator('#video-hint').isEnabled(),'Helper input remained busy after actual SDK error');
 record('rewarded-no-reward',{actualSdkLoadError:true,earned,hintDelta:after.profile.hints-before.profile.hints,coinDelta:after.profile.coins-before.profile.coins,receiptDelta:(after.platform?.receipts?.length??0)-(before.platform?.receipts?.length??0),pendingBefore,pendingAfter,fullscreen:await native('fullscreenState'),network:'Actual wifi/data disabled; transport failure, not organic provider no-fill'});
 await capture('actual-refusal-no-reward');
 // Product closes the helper sheet when launching the real SDK request.
 // A load refusal can therefore already be back on the game screen.
 if(await page.locator('#helper-return').isVisible())await nativeTap(page,'#helper-return');
 if(await page.locator('#settings-done').isVisible())await nativeTap(page,'#settings-done');
 await page.waitForFunction(()=>document.querySelector('#app')?.getAttribute('data-screen')==='game');
 const box=await page.locator('#game-root').boundingBox();assert(box);
 await nativeTouch(page,box.x+box.width*.87,box.y+box.height*.12);await pause(1500);
 const input=await saved();writeFileSync(out+'/after-real-input.json',JSON.stringify(input,null,2));
 assert.equal(input.attempt.board.stock.length,after.attempt.board.stock.length-1,'Actual input did not recover after SDK error');
 record('actual-input-recovered',{beforeStock:after.attempt.board.stock.length,afterStock:input.attempt.board.stock.length,beforeMoves:after.attempt.board.movesLeft,afterMoves:input.attempt.board.movesLeft});
 await capture('actual-input-after-refusal');
 for(let i=0;i<45&&!phase(logs.slice(offlineStart),'interstitial','load_error');i++)await pause(1000);
 assert(phase(logs.slice(offlineStart),'interstitial','load_error'),'Offline interstitial SDK load_error not observed');
 const restoredStart=logs.length;adb('shell','svc','wifi','enable');adb('shell','svc','data','enable');
 record('network-restored',{noMoreProductClick:true});
 await pause(65000);
 assert(phase(logs.slice(restoredStart),'interstitial','request')&&phase(logs.slice(restoredStart),'interstitial','loaded'),'No autonomous actual SDK request/load after restoring transport');
 assert((await native('status')).interstitialLoaded,'Actual SDK creative not ready after recovery');
 assert((await native('status')).rewardedLoaded,'Actual rewarded creative not ready after recovery');
 await capture('automatic-network-recovery');
 record('result',{status:'PASS_ACTUAL_SDK_NO_EARNED_LOAD_REFUSAL_AND_AUTOMATIC_RECOVERY',earlyDismissWithoutEarned:'NOT_TESTED_BY_THIS_TRANSPORT_REFUSAL; separate actual demo attempts retain their observed boundary',physicalDevice:'NOT_TESTED',organicProviderNoFill:'NOT_OBSERVED'});
}catch(error){record('failure',{reason:String(error)});try{screenshot('failure');}catch{}process.exitCode=1;}
finally{
 try{adb('shell','svc','wifi','enable');adb('shell','svc','data','enable');}catch{}
 if(video){video.kill('SIGINT');await pause(1000);try{adb('pull','/sdcard/pf253-no-reward.mp4',out+'/actual-no-reward-and-recovery.mp4');}catch{}}
 log.kill();
 if(browser)await Promise.race([browser.close().catch(()=>{}),pause(5000)]);
 process.exit(process.exitCode??0);
}

