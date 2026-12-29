// QA-only comparator: observe first real interstitial on the previously verified Seeds test APK.
import assert from 'node:assert/strict';
import {execFileSync,spawn} from 'node:child_process';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {_android} from 'playwright';
import {nativeTouch,nativeTap,androidWebView,releaseBootLauncher,dismissImmersiveHelp} from './pf253-android-webview.mjs';
import {findSdkCloseCross,findSdkStoryNext} from './sdk-pair-seeds-controls.mjs';
const kind=process.argv[2],pkg=process.env.QA_PKG;
assert(['seeds','solitaire','early-reward','watched-reward'].includes(kind));
const expected={seeds:'com.seedsbits.game.preview',solitaire:'com.danilah.asocsolitair.debug.rc','early-reward':'com.danilah.asocsolitair.debug.rc','watched-reward':'com.danilah.asocsolitair.debug.rc'}[kind];
assert.equal(pkg,expected);const out='.recording/sdk-pair/'+kind;mkdirSync(out,{recursive:true});
const events=[];const rec=(stage,v={})=>{events.push({stage,ms:Date.now(),...v});writeFileSync(out+'/events.json',JSON.stringify(events,null,2));};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const adb=(...args)=>execFileSync('adb',args,{encoding:'utf8',timeout:25000,maxBuffer:32*1024*1024}).trim();
const sha=buf=>createHash('sha256').update(buf).digest('hex');
const shot=name=>{const b=execFileSync('adb',['exec-out','screencap','-p'],{timeout:10000,maxBuffer:20*1024*1024});assert.equal(b.toString('ascii',1,4),'PNG');if(name)writeFileSync(out+'/'+name+'.png',b);return b;};
const focus=()=>adb('shell','dumpsys','window').split('\n').find(s=>/mCurrentFocus\s*=/.test(s))?.trim()??'';
const provider=f=>f.includes(pkg+'/com.yandex.mobile.ads.common.AdActivity');
const main=f=>f.includes(pkg+'/')&&f.includes('MainActivity')&&!provider(f);
const log=()=>adb('logcat','-d','-v','epoch','-s','SolitaireAds:D','YandexAds:I','QAAdsProbe:I');
const cb=(kind,phase)=>new RegExp('\\b'+kind+'\\s+\\S+\\s+'+phase+'(?:\\s|$)').test(log());
async function until(fn,ms,msg){const end=Date.now()+ms;let last;while(Date.now()<end){try{last=await fn();if(last)return last;}catch(e){last=String(e)}await wait(300);}throw Error(msg+' '+String(last));}
function rect(n){const b=n.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/);return b&&[+b[1],+b[2],+b[3],+b[4]];}
function physicalTap(bounds){adb('shell','input','tap',String(Math.round((bounds[0]+bounds[2])/2)),String(Math.round((bounds[1]+bounds[3])/2)));}
function snapshot(){try{adb('shell','rm','-f','/sdcard/sdk-pair-ui.xml');execFileSync('adb',['shell','uiautomator','dump','/sdcard/sdk-pair-ui.xml'],{timeout:6000,stdio:'ignore'});return adb('shell','cat','/sdcard/sdk-pair-ui.xml')}catch{return ''}}
function safeLabel(xml){
 const nodes=[...xml.matchAll(/<node\b[^>]*>/g)].map(m=>m[0]);
 const exact=/^(?:close(?: ad| video)?|dismiss|skip(?: ad| video)?|next video|закрыть(?: рекламу| видео)?|пропустить(?: рекламу| видео)?|следующее видео)$/i;
 return nodes.find(n=>n.includes('package="'+pkg+'"')&&n.includes('enabled="true"')&&n.includes('clickable="true"')&&[...n.matchAll(/(?:text|content-desc)="([^"]*)"/g)].some(m=>exact.test(m[1]))&&(()=>{const b=rect(n);return b&&b[2]>b[0]&&b[3]>b[1]})());
}
function glyph(b){
 const w=b.readUInt32BE(16),h=b.readUInt32BE(20);
 const raw=execFileSync('ffmpeg',['-v','error','-threads','1','-f','image2pipe','-vcodec','png','-i','pipe:0','-frames:v','1','-f','rawvideo','-pix_fmt','rgba','-threads','1','pipe:1'],{input:b,maxBuffer:20*1024*1024,timeout:12000});
 assert.equal(raw.length,w*h*4);
 const c=findSdkCloseCross(raw,w,h);if(c)return {role:'close-cross',...c,wPixels:w,hPixels:h};
 const n=findSdkStoryNext(raw,w,h);if(n)rec('candidate-unlabelled-story-next-observed-only',{...n,wPixels:w,hPixels:h});return null;
}
let device,wrapped,page,recording,seenProvider=false,seedShowCallsBefore=null,seedAdObservedAt=0;
async function ensureOwnFocus(){
 let recovered=false;const deadline=Date.now()+25000;
 while(!main(focus())&&Date.now()<deadline){
  const f=focus();
  if(!recovered&&/com\.google\.android\.apps\.nexuslauncher/.test(f)&&/(?:Not.?Responding|ApplicationError|\bANR\b)/i.test(f)){
   releaseBootLauncher(rec);recovered=true;
   adb('shell','am','start','-W','-n',pkg+'/'+(kind==='seeds'?'.MainActivity':'com.danilah.asocsolitair.MainActivity'));
  }
  await dismissImmersiveHelp(out,rec);await wait(400);
 }
 assert(main(focus()),'HARNESS_ENV actual app Activity not focused: '+focus());rec('actual-target-focused',{focus:focus(),launcherRecovery:recovered});
 const b=shot('health-before-ad');const w=b.readUInt32BE(16),h=b.readUInt32BE(20);const raw=execFileSync('ffmpeg',['-v','error','-f','image2pipe','-vcodec','png','-i','pipe:0','-frames:v','1','-f','rawvideo','-pix_fmt','rgba','pipe:1'],{input:b,maxBuffer:20*1024*1024,timeout:10000});assert.equal(raw.length,w*h*4);rec('recorder-health',{width:w,height:h,ffmpeg:true});
}
async function startRecording(){
 const path='/sdcard/sdk-pair-'+kind+'.mp4';adb('shell','rm','-f',path);
 recording=spawn('adb',['shell','screenrecord','--time-limit','180',path],{stdio:'ignore'});
 await until(()=>{try{return Number(adb('shell','stat','-c','%s',path))>1024}catch{return false}},15000,'SCREENRECORD_NOT_ARMED');rec('video-armed');
}
async function stopRecording(){
 if(!recording)return;try{recording.kill('SIGINT');await wait(1200);adb('pull','/sdcard/sdk-pair-'+kind+'.mp4',out+'/fullscreen.mp4')}catch(e){rec('video-pull-error',{error:String(e)})}recording=undefined;
}
async function native(method,args={}){
 return await page.evaluate(async ({m,a})=>window.Capacitor.nativePromise('SolitaireAds',m,a),{m:method,a:args});
}
const seedDiag=()=>page.evaluate(()=>window.Capacitor.Plugins.SeedsMonetization.bannerDiagnostics());
const save=()=>page.evaluate(async()=>JSON.parse((await window.Capacitor.nativePromise('SolitaireStorage','get',{key:'asoc-solitaire.save.v1'})).value));
async function tap(sel){
 const l=page.locator(sel);await l.waitFor({state:'visible',timeout:15000});assert(await l.isEnabled());const hit=await l.evaluate(e=>{const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return {x,y,hit:e.contains(document.elementFromPoint(x,y))}});
 assert(hit.hit,'Real DOM target not hit: '+sel);await nativeTouch(page,hit.x,hit.y);
}
async function connectedSeed(){
 [device]=await _android.devices({omitDriverInstall:true});assert(device);
 const view=await device.webView({pkg},{timeout:45000});const attached=await view.page();page=attached.context().pages().find(p=>/^https?:\/\/localhost(?:[/:?#]|$)/.test(p.url()));assert(page,'Seeds own localhost WebView missing');
 await until(()=>page.evaluate(()=>!!document.querySelector('#dialog')&&!document.querySelector('#app')?.inert&&document.hasFocus()),45000,'Seeds Home/board not ready');rec('seed-transport',{userAgent:await page.evaluate(()=>navigator.userAgent)});
}
async function seedRoute(){
 await connectedSeed();
 // Match the exact donor's original firsthand route (not injected progress).
 const remaining=page.locator('#remaining');
 if(await remaining.isVisible()&&Number((await remaining.innerText()).trim())===8){
  for(const [a,b,n] of [[8,17,6],[4,5,4],[9,11,2],[7,14,0]]) {
   await tap('#board button[data-index="'+a+'"]');await tap('#board button[data-index="'+b+'"]');
   await until(async()=>Number((await remaining.innerText()).trim())===n,12000,'Donor actual pair result differed');
  }
  // One genuine OS permission denial, only when the actual permission dialog is visible.
  const end=Date.now()+20000;while(Date.now()<end){
   const f=focus();if(/permissioncontroller/i.test(f)){
    const xml=snapshot(),node=[...xml.matchAll(/<node\b[^>]*>/g)].map(m=>m[0]).find(n=>n.includes(':id/permission_deny_button"')&&/package="com\.(?:google\.)?android\.permissioncontroller"/.test(n)&&n.includes('enabled="true"')&&rect(n));
    if(node){shot('actual-permission');physicalTap(rect(node));rec('actual-permission-denied');break;}
   }else if(await page.locator('#play-again').isVisible()&&await page.evaluate(()=>!document.querySelector('#app').inert&&document.hasFocus()))break;
   await wait(500);
  }
  await until(()=>page.evaluate(()=>document.hasFocus()&&!document.querySelector('#app').inert),20000,'Seed first result not available');
  await tap('#play-again');await until(()=>page.evaluate(()=>document.querySelector('#mode')?.textContent?.includes('2')),20000,'Seed second real board absent');
 }
 else if(await page.locator('#resume').isVisible()){
  // Exact donor's Home route; a fresh known preview may open Home after startup.
  await tap('#resume');await until(()=>page.evaluate(()=>!document.querySelector('#dialog').open),15000,'Seed protected first entry absent');
 }
 assert(await page.locator('#menu').isVisible(),'Seed ordinary board route unavailable');
 await tap('#menu');await until(()=>page.evaluate(()=>document.querySelector('#dialog').open),15000,'Seed genuine Home absent');
 // Reproduce protected app entry, without changing any ad/cooldown preference.
 adb('shell','input','keyevent','KEYCODE_HOME');await wait(800);adb('shell','am','start','-W','-n',pkg+'/.MainActivity');
 await until(()=>page.evaluate(()=>document.hasFocus()&&!document.hidden),15000,'Seed foreground missing');
 const rd=await until(async()=>{const d=await seedDiag();return d?.interstitialReady&&d.cooldownRemainingMs===0&&d},220000,'Seed real loaded/cooldown precondition unavailable');
 rec('seed-ad-ready',{interstitialReady:rd.interstitialReady,cooldownRemainingMs:rd.cooldownRemainingMs,baselineShowCalls:rd.fullscreenShowCalls});
 // Arm recording before first eligible Resume. Actual provider focus is
 // sufficient to *observe* the first ad; never impose the historical
 // protected-entry expectation before observing the genuine SDK Activity.
 await startRecording();
 if(await observeSeedResume(rd,'first-eligible-resume'))return;
 assert(main(focus()),'Seed game focus absent before the second ordinary entry');
 await tap('#menu');await until(()=>page.evaluate(()=>document.querySelector('#dialog').open),15000,'Seed genuine internal Home absent');
 const pre=await seedDiag();
 if(await observeSeedResume(pre,'second-eligible-resume'))return;
 throw Error('Seed actual provider Activity absent on both legitimate entries');
}
async function observeSeedResume(pre,route){
 assert(Number.isInteger(pre.fullscreenShowCalls));seedShowCallsBefore=pre.fullscreenShowCalls;
 rec('seed-resume-attempt',{route,baselineShowCalls:seedShowCallsBefore,interstitialReady:pre.interstitialReady,cooldownRemainingMs:pre.cooldownRemainingMs});
 await tap('#resume');
 const end=Date.now()+22000;let stableBoardAt=0;
 while(Date.now()<end){
  const f=focus();
  if(provider(f)){
   seenProvider=true;seedAdObservedAt=Date.now();shot('provider-first-focus');rec('provider-focused',{route,focus:f});
   const d=await Promise.race([seedDiag().catch(()=>null),wait(5000).then(()=>null)]);
   if(d && d.fullscreen&&d.lastFullscreenKind==='interstitial'&&d.lastFullscreenStatus==='shown'&&d.fullscreenShowCalls===seedShowCallsBefore+1)
    rec('provider-shown',{route,focus:focus(),state:d});
   else {
    if(d&&d.lastFullscreenKind==='rewarded')throw Error('INVALID_UNEXPECTED_REWARDED_FORMAT');
    rec('provider-shown-callback-not-yet-observed',{route,focus:focus(),state:d});
   }
   return true;
  }
  if(f&&!main(f)&&!f.includes('mCurrentFocus=null'))throw Error('INVALID_EXTERNAL_OR_UNEXPECTED_NATIVE_WINDOW');
  if(main(f)){
   const d=await Promise.race([seedDiag().catch(()=>null),wait(1500).then(()=>null)]);
   if(provider(focus()))continue;
   const board=await Promise.race([page.evaluate(()=>document.hasFocus()&&!document.hidden&&!document.querySelector('#dialog').open).catch(()=>false),wait(1500).then(()=>false)]);
   if(provider(focus()))continue;
   if(d&&d.fullscreenShowCalls>seedShowCallsBefore&&d.lastFullscreenStatus==='closed'){rec('seed-terminal-before-observation',{route,state:d,focus:focus()});throw Error('Actual terminal recorded but provider not visually observed; no second ad');}
   if(board&&d&&d.fullscreen===false&&d.lastFullscreenStatus!=='requested'){
    if(!stableBoardAt)stableBoardAt=Date.now();
    if(Date.now()-stableBoardAt>=2000){rec('seed-no-provider-return',{route,state:d,focus:focus()});return false;}
   }else stableBoardAt=0;
  }
  await wait(250);
 }
 throw Error('Seed Resume neither actual provider nor stable interactive game');
}
async function solitaireRoute(reward){
 wrapped=await androidWebView(pkg,rec,{outDir:out});page=wrapped.contexts()[0].pages().find(x=>/^https?:\/\/localhost/.test(x.url()));assert(page);
 const m=await page.evaluate(()=>fetch('/release-manifest.json').then(r=>r.json()));assert.equal(m.commit,'fdf254ef8f2f22244df5c8a9e06921e66206d76f');assert.equal(m.androidVersionCode,104);assert.equal(m.sdkMode,'test');assert.equal(m.packageId,pkg);
 if(await page.locator('#home-play').isVisible())await nativeTap(page,'#home-play');
 for(const selector of ['#learn-rule .primary[data-lesson-close]','#learn [data-close]'])if(await page.locator(selector).isVisible())await nativeTap(page,selector);
 await page.waitForSelector('#game-root[data-dealing="0"]');assert.equal((await page.locator('#level-number').innerText()).trim(),'Уровень 81');
 if(reward){
  await nativeTap(page,'#menu');await nativeTap(page,'#helpers-open');
  await until(async()=>{const st=await native('status');return st.rewardedLoaded&&await page.locator('#video-hint').isVisible()&&await page.locator('#video-hint').isEnabled()},90000,'Actual rewarded eligibility unavailable');
  const before=await save();rec('reward-before',{hints:before.profile.hints,receipts:before.platform?.receipts?.length??0});
  await startRecording();await nativeTap(page,'#video-hint');await until(()=>cb('rewarded','show')&&provider(focus()),30000,'Rewarded show not observed');seenProvider=true;rec('provider-shown',{focus:focus()});
  return before;
 }
 // Same actual L81, native loaded SDK, 180-second cadence and a real draw.
 const loaded=await until(async()=>{const st=await native('status');return st.interstitialLoaded&&st},90000,'Real Code104 interstitial not loaded');rec('solitaire-ad-ready',{interstitialLoaded:loaded.interstitialLoaded});
 await wait(185000);await startRecording();const before=await save(),r=await page.locator('#game-root').boundingBox();assert(r);await nativeTouch(page,r.x+r.width*.87,r.y+r.height*.12);
 await until(()=>provider(focus())&&cb('interstitial','show'),25000,'Solitaire actual provider show absent');seenProvider=true;rec('provider-shown',{focus:focus(),beforeStock:before.attempt.board.stock.length,beforeMoves:before.attempt.board.movesLeft});
 return before;
}

async function checkTerminal(){
 if(!main(focus()))return false;
 if(kind==='seeds'){const d=await seedDiag();return d?.fullscreen===false&&d.focused&&d.lastFullscreenStatus==='closed'&&d.lastFullscreenKind==='interstitial'&&d.fullscreenShowCalls===seedShowCallsBefore+1&&d;}
 if(kind==='solitaire'||kind==='early-reward'||kind==='watched-reward'){const s=await native('fullscreenState');return s.session==='idle'&&s.foreground&&cb(kind==='solitaire'?'interstitial':'rewarded','dismiss')&&s;}
 throw Error('No actual admitted route');
}
async function returnFromProvider(mode='interstitial'){
 const t=kind==='seeds'?seedAdObservedAt:Date.now();assert(t>0);let backed=false,lastDump=0,n=0;let earnedAt=0;
 while(Date.now()-t<160000){
  const f=focus();
  // An observed ad click/external navigation cannot count as legitimate closure.
  if(/(?:\bad_clicked\b|onAdClicked|QAAdsProbe:\s+clicked)/i.test(log()))throw Error('INVALID_CLICK_CALLBACK');
  if(main(f)){const end=await checkTerminal().catch(()=>false);if(end){rec('actual-terminal',{focus:f,state:end});return true;}await wait(300);continue;}
  if(!provider(f)){
   if(f&&!f.includes('mCurrentFocus=null')){rec('unexpected-window',{focus:f});throw Error('INVALID_EXTERNAL_OR_UNEXPECTED_NATIVE_WINDOW');}
   await wait(250);continue;
  }
  const earned=mode==='watched'&&cb('rewarded','earned');if(earned&&!earnedAt)earnedAt=Date.now();
  // Only one real Android Back, only while actual provider owns focus. The
  // watched case never tries to close before actual earned; early tries at 1s.
  const mayBack=mode==='early'?Date.now()-t>=1000:mode==='watched'?earnedAt&&Date.now()-earnedAt>=1000:Date.now()-t>=120000;
  if(!backed&&mayBack&&provider(focus())){shot('before-real-Back');adb('shell','input','keyevent','KEYCODE_BACK');backed=true;rec('real-system-Back',{focus:f,mode,earnedBeforeBack:Boolean(earned)});await wait(500);continue;}
  const b=shot('observation-'+(++n));const g=glyph(b);
  // Anonymous glyph detection is observational only: no tapping unknown art.
  if(g)rec('candidate-unlabelled-cross-observed-only',{focus:f,...g});
  if(Date.now()-lastDump>6000){
   lastDump=Date.now();const xml=snapshot();if(xml)writeFileSync(out+'/hierarchy-'+n+'.xml',xml);
   const node=safeLabel(xml);if(node&&provider(focus())){
    const labels=[...node.matchAll(/(?:text|content-desc)="([^"]*)"/g)].map(m=>m[1]).filter(Boolean);
    const explicitNext=labels.some(x=>/^(next video|следующее видео)$/i.test(x));
    if(mode!=='watched'||earned||explicitNext){shot('observed-sdk-control-'+n);rec('actual-label-close',{labels,focus:f,bounds:rect(node)});physicalTap(rect(node));await wait(500);continue;}
   }
  }
  await wait(350);
 }
 const finalNative=kind==='seeds'?await Promise.race([seedDiag().catch(()=>null),wait(3000).then(()=>null)]):null;rec('provider-terminal-unconfirmed',{focus:focus(),elapsedMs:Date.now()-t,earnedAt,finalNative});shot('final-provider');return false;
}

let state, result='BLOCKED_ROUTE',exit=4;
try{
 assert.equal(adb('shell','getprop','ro.kernel.qemu'),'1');
 rec('device',{api:adb('shell','getprop','ro.build.version.sdk'),size:adb('shell','wm','size'),density:adb('shell','wm','density'),pkg,mode:kind});
 await ensureOwnFocus();
 if(kind==='seeds')await seedRoute();
 else state=await solitaireRoute(kind!=='solitaire');
 assert(seenProvider);
 const terminal=await returnFromProvider(kind==='early-reward'?'early':kind==='watched-reward'?'watched':'interstitial');
 if(!terminal){result='FAIL_PROVIDER_TERMINAL';exit=1;}
 else if(kind==='solitaire'){
  await until(async()=>{const a=await save();return a.attempt.board.stock.length===state.attempt.board.stock.length-1&&a},15000,'Accepted real stock draw did not commit exactly once');
  const a=await save();await until(async()=>{const b=await native('bannerDiagnostics');return b.loaded&&b.visible},12000,'Banner not restored');
  rec('solitaire-action-committed',{before:state.attempt.board.stock.length,after:a.attempt.board.stock.length});
  result='PASS_REAL_TERMINAL_AND_ACTION';exit=0;
 }else if(kind==='early-reward'||kind==='watched-reward'){
  const delta=kind==='watched-reward'?2:0;
  const beforeIds=state.platform?.receipts??[];
  const a=await until(async()=>{const v=await save();const p=await native('pending');return v.profile.hints===state.profile.hints+delta&&(v.platform?.receipts??[]).length===beforeIds.length+(delta?1:0)&&p.receipts.length===0&&v},15000,'Expected exact durable hint amount, one receipt and native journal ACK not reached');
  const ids=a.platform?.receipts??[];assert.equal(ids.filter(x=>!beforeIds.includes(x)).length,delta?1:0);assert.equal(new Set(ids).size,ids.length);assert.equal(cb('rewarded','earned'),Boolean(delta));assert.deepEqual(a.attempt.board,state.attempt.board);
  rec('actual-reward-settlement',{expected:delta,actual:a.profile.hints-state.profile.hints,newReceipts:ids.filter(x=>!beforeIds.includes(x)).length,nativePending:0,actualEarned:Boolean(delta)});
  await wrapped.close();wrapped=undefined;adb('shell','am','force-stop',pkg);adb('shell','am','start','-W','-n',pkg+'/com.danilah.asocsolitair.MainActivity');wrapped=await androidWebView(pkg,rec,{outDir:out});page=wrapped.contexts()[0].pages().find(x=>/^https?:\/\/localhost/.test(x.url()));assert(page);
  const re=await save();assert.equal(re.profile.hints,a.profile.hints);assert.deepEqual(re.platform?.receipts??[],ids);assert.equal((await native('pending')).receipts.length,0);assert.deepEqual(re.attempt.board,a.attempt.board);rec('actual-reward-relaunch',{hints:re.profile.hints,receipts:ids.length,nativePending:0});
  result=delta?'PASS_WATCHED_HELPER_PLUS_TWO_REAL_DISMISS_ACK':'PASS_EARLY_NO_EARNED_REAL_DISMISS';exit=0;
 }else if(kind==='seeds'){
  await until(()=>page.evaluate(()=>!document.querySelector('#dialog').open&&document.hasFocus()),12000,'Seed game not interactive after terminal');
  const d=await seedDiag();assert(d.visible);rec('seed-restored',{visible:d.visible,focus:d.focused,status:d.lastFullscreenStatus});result='PASS_REAL_TERMINAL_AND_GAME';exit=0;
 }else throw Error('Unrecognized actual route');
}catch(e){seenProvider=seenProvider||provider(focus());result=String(e).includes('HARNESS_ENV')?'HARNESS_ENV':String(e).includes('INVALID_')?'INVALID_CONTROL_OR_NAVIGATION':seenProvider?'FAIL_ACTUAL_PROVIDER_OR_PRODUCT':'BLOCKED_ROUTE';exit=seenProvider?1:4;rec('failure',{error:String(e),focus:focus()});try{shot('failure')}catch{}}
finally{
 try{await stopRecording()}catch{}try{writeFileSync(out+'/logcat.txt',log());writeFileSync(out+'/window.txt',adb('shell','dumpsys','window','windows'));writeFileSync(out+'/media.txt',adb('shell','dumpsys','media.metrics'));}catch{}
 rec('result',{result,exit,seenProvider});await wrapped?.close().catch(()=>{});await device?.close().catch(()=>{});process.exitCode=exit;
}
