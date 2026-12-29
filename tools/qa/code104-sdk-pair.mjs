// QA-only comparator: execute only previously signed test-mode APKs, or the tiny fallback sample.
import assert from 'node:assert/strict';
import {execFileSync,spawn} from 'node:child_process';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {_android} from 'playwright';
import {nativeTouch,nativeTap,androidWebView} from './pf253-android-webview.mjs';
import {findSdkCloseCross,findSdkStoryNext} from './sdk-pair-seeds-controls.mjs';
const kind=process.argv[2],pkg=process.env.QA_PKG;
assert(['seeds','solitaire','sdk85','sdk86','early-reward'].includes(kind));
const expected={seeds:'com.seedsbits.game.preview',solitaire:'com.danilah.asocsolitair.debug.rc','early-reward':'com.danilah.asocsolitair.debug.rc',sdk85:'com.danilah.qa.sdkprobe.v85',sdk86:'com.danilah.qa.sdkprobe.v86'}[kind];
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
 const exact=/^(?:close(?: ad| video)?|dismiss|skip(?: ad| video)?|next|закрыть(?: рекламу| видео)?|пропустить(?: рекламу| видео)?|далее|следующее видео)$/i;
 return nodes.find(n=>n.includes('package="'+pkg+'"')&&n.includes('enabled="true"')&&n.includes('clickable="true"')&&[...n.matchAll(/(?:text|content-desc)="([^"]*)"/g)].some(m=>exact.test(m[1]))&&rect(n));
}
function glyph(b){
 const w=b.readUInt32BE(16),h=b.readUInt32BE(20);
 const raw=execFileSync('ffmpeg',['-v','error','-threads','1','-f','image2pipe','-vcodec','png','-i','pipe:0','-frames:v','1','-f','rawvideo','-pix_fmt','rgba','-threads','1','pipe:1'],{input:b,maxBuffer:20*1024*1024,timeout:12000});
 assert.equal(raw.length,w*h*4);
 const c=findSdkCloseCross(raw,w,h);if(c)return {role:'close-cross',...c,wPixels:w,hPixels:h};
 const n=findSdkStoryNext(raw,w,h);if(n)rec('candidate-unlabelled-story-next-observed-only',{...n,wPixels:w,hPixels:h});return null;
}
let device,wrapped,page,recording,seenProvider=false;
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
 await tap('#resume');await until(()=>page.evaluate(()=>!document.querySelector('#dialog').open),15000,'Seed protected app entry did not return');assert(!(await seedDiag()).fullscreen,'Unexpected ad on protected first entry');
 await tap('#menu');await until(()=>page.evaluate(()=>document.querySelector('#dialog').open),15000,'Seed genuine internal Home absent');
 await startRecording();const pre=await seedDiag();await tap('#resume');
 await until(()=>provider(focus()),22000,'Seed actual provider Activity absent');seenProvider=true;const d=await Promise.race([seedDiag().catch(()=>null),wait(5000).then(()=>null)]);
 rec('provider-shown',{focus:focus(),state:d});assert(d&&d.fullscreen&&d.lastFullscreenKind==='interstitial'&&d.lastFullscreenStatus==='shown'&&d.fullscreenShowCalls>pre.fullscreenShowCalls,'Seed actual native show not established');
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
async function bareRoute(){
 const node=await until(()=>{const xml=snapshot();return [...xml.matchAll(/<node\b[^>]*>/g)].map(m=>m[0]).find(n=>n.includes('package="'+pkg+'"')&&n.includes('text="Show demo interstitial"')&&n.includes('enabled="true"')&&rect(n))},70000,'Official sample button unavailable');
 await startRecording();physicalTap(rect(node));await until(()=>provider(focus())&&log().includes('QAAdsProbe: show'),25000,'SDK sample show absent');seenProvider=true;rec('provider-shown',{focus:focus()});
}
async function checkTerminal(){
 if(!main(focus()))return false;
 if(kind==='seeds'){const d=await seedDiag();return d?.fullscreen===false&&d.focused&&d.lastFullscreenStatus==='closed'&&d.lastFullscreenKind==='interstitial'&&d;}
 if(kind==='solitaire'||kind==='early-reward'){const s=await native('fullscreenState');return s.session==='idle'&&s.foreground&&cb(kind==='early-reward'?'rewarded':'interstitial','dismiss')&&s;}
 return log().includes('QAAdsProbe: dismiss')&&{actualCallback:true};
}
async function returnFromProvider(early=false){
 const t=Date.now();let backed=false,lastGlyph=null,lastDump=0;let n=0;
 while(Date.now()-t<160000){
  const f=focus();
  if(main(f)){const end=await checkTerminal().catch(()=>false);if(end){rec('actual-terminal',{focus:f,state:end});return true;}await wait(300);continue;}
  if(!provider(f)){rec('unexpected-window',{focus:f});await wait(500);continue;}
  // A visible real Back action once, never while the game Activity owns focus.
  if(!backed&&Date.now()-t>=(early?1000:120000)){if(provider(focus())){shot('before-real-Back');adb('shell','input','keyevent','KEYCODE_BACK');backed=true;rec('real-system-Back',{focus:f,early});}await wait(500);continue;}
  const b=shot('observation-'+(++n));const g=glyph(b);
  // Exact donor pixel detector plus two consecutive stable observations. Do not
  // treat video/card/CTA text or a guessed coordinate as an authorized control.
  if(g&&lastGlyph&&g.role===lastGlyph.role&&Math.abs(g.x-lastGlyph.x)<4&&Math.abs(g.y-lastGlyph.y)<4&&provider(focus())){
   rec('actual-visible-sdk-glyph',{focus:f,...g});adb('shell','input','tap',String(g.x),String(g.y));lastGlyph=null;await wait(500);continue;
  }
  lastGlyph=g??null;
  if(Date.now()-lastDump>6000){
   lastDump=Date.now();const xml=snapshot();if(xml)writeFileSync(out+'/hierarchy-'+n+'.xml',xml);
   const node=safeLabel(xml);if(node&&provider(focus())){rec('actual-label-close',{label:node.replace(/.*(?:text|content-desc)="([^"]*)".*/,'$1'),focus:f});physicalTap(rect(node));await wait(500);continue;}
  }
  await wait(450);
 }
 rec('provider-terminal-unconfirmed',{focus:focus(),elapsedMs:Date.now()-t});shot('final-provider');return false;
}
let state, result='BLOCKED_ROUTE',exit=4;
try{
 assert.equal(adb('shell','getprop','ro.kernel.qemu'),'1');
 rec('device',{api:adb('shell','getprop','ro.build.version.sdk'),size:adb('shell','wm','size'),density:adb('shell','wm','density'),pkg,mode:kind});
 if(kind==='seeds')await seedRoute();
 else if(kind==='solitaire'||kind==='early-reward')state=await solitaireRoute(kind==='early-reward');
 else await bareRoute();
 assert(seenProvider);
 const terminal=await returnFromProvider(kind==='early-reward');
 if(!terminal){result='FAIL_PROVIDER_TERMINAL';exit=1;}
 else if(kind==='solitaire'){
  await until(async()=>{const a=await save();return a.attempt.board.stock.length===state.attempt.board.stock.length-1&&a},15000,'Accepted real stock draw did not commit exactly once');
  const a=await save();await until(async()=>{const b=await native('bannerDiagnostics');return b.loaded&&b.visible},12000,'Banner not restored');
  rec('solitaire-action-committed',{before:state.attempt.board.stock.length,after:a.attempt.board.stock.length});
  result='PASS_REAL_TERMINAL_AND_ACTION';exit=0;
 }else if(kind==='early-reward'){
  await wait(2000);const a=await save();assert(!cb('rewarded','earned'),'EARLY_DISMISS_EARNED; no unearned proof');assert.equal(a.profile.hints,state.profile.hints);assert.equal(a.platform?.receipts?.length??0,state.platform?.receipts?.length??0);assert.equal((await native('pending')).receipts.length,0);rec('early-no-grant',{hints:a.profile.hints,receipts:a.platform?.receipts?.length??0});await wrapped.close();wrapped=undefined;adb('shell','am','force-stop',pkg);adb('shell','am','start','-W','-n',pkg+'/com.danilah.asocsolitair.MainActivity');wrapped=await androidWebView(pkg,rec,{outDir:out});page=wrapped.contexts()[0].pages().find(x=>/^https?:\/\/localhost/.test(x.url()));assert(page);const re=await save();assert.equal(re.profile.hints,state.profile.hints);assert.equal(re.platform?.receipts?.length??0,state.platform?.receipts?.length??0);rec('early-no-grant-after-relaunch');result='PASS_EARLY_NO_EARNED_REAL_DISMISS';exit=0;
 }else if(kind==='seeds'){
  await until(()=>page.evaluate(()=>!document.querySelector('#dialog').open&&document.hasFocus()),12000,'Seed game not interactive after terminal');
  const d=await seedDiag();assert(d.visible);rec('seed-restored',{visible:d.visible,focus:d.focused,status:d.lastFullscreenStatus});result='PASS_REAL_TERMINAL_AND_GAME';exit=0;
 }else{result='PASS_SDK_ONLY_REAL_TERMINAL';exit=0;}
}catch(e){seenProvider=seenProvider||provider(focus());result=seenProvider?'FAIL_ACTUAL_PROVIDER_OR_PRODUCT':'BLOCKED_ROUTE';exit=seenProvider?1:4;rec('failure',{error:String(e),focus:focus()});try{shot('failure')}catch{}}
finally{
 try{await stopRecording()}catch{}try{writeFileSync(out+'/logcat.txt',log());writeFileSync(out+'/window.txt',adb('shell','dumpsys','window','windows'));writeFileSync(out+'/media.txt',adb('shell','dumpsys','media.metrics'));}catch{}
 rec('result',{result,exit,seenProvider});await wrapped?.close().catch(()=>{});await device?.close().catch(()=>{});process.exitCode=exit;
}
