/** Actual API36 window/input/Home motion. Test fixtures are transported offline. */
import {androidWebView,nativeTap,nativeTouch} from './pf253-android-webview.mjs';
import {adb,installNativeFixture,nativeStatePath} from './native-canonical-fixture.mjs';
import {execFileSync,spawn} from 'node:child_process';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const productCommit=process.env.ASOC_QA_APK_COMMIT??execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const pkg='com.danilah.asocsolitair.debug.rc',out='.recording/issue255/native';mkdirSync(out,{recursive:true});
const fixtures=JSON.parse(readFileSync(process.env.ASOC_NATIVE_FIXTURES??'.recording/issue255/native-fixtures.json','utf8'));
assert.equal(fixtures.ordered?.length,4,'Four canonical ordered fixture sizes required');
const rows=[],record=(stage,details={})=>{rows.push({stage,time:new Date().toISOString(),...details});writeFileSync(out+'/events.json',JSON.stringify(rows,null,2));};
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const screenshot=stage=>writeFileSync(out+'/'+stage+'.png',execFileSync('adb',['exec-out','screencap','-p'],{maxBuffer:32*1024*1024,timeout:30000}));
let browser,page;
async function connect(){adb('shell','monkey','-p',pkg,'-c','android.intent.category.LAUNCHER','1');browser=await androidWebView(pkg,record,{outDir:out});page=browser.contexts().flatMap(c=>c.pages()).find(p=>/^https?:\/\/localhost(?:[/:]|$)/.test(p.url()));assert(page);await page.waitForSelector('#app[data-ready=true]',{timeout:60000});}
async function reconnectConfiguration(before){
 try {
  // The Activity often handles the new configuration without replacing its
  // WebView. Keep the live session while SystemUI swaps navigation overlays.
  await page.waitForSelector('#app[data-ready=true]',{timeout:5000});
  await page.waitForFunction(()=>window.Capacitor?.isNativePlatform(),undefined,{timeout:5000});
  assert.equal((await saved()).attempt.id,before.attempt.id);
  record('configuration-WebView-retained',{attemptId:before.attempt.id});
 } catch(error) {
  record('configuration-WebView-reattach',{reason:String(error)});
  await browser?.close().catch(()=>{});browser=undefined;await connect();
  assert.equal((await saved()).attempt.id,before.attempt.id);
 }
 await game();
}
const saved=()=>page.evaluate(async()=>JSON.parse((await window.Capacitor.nativePromise('SolitaireStorage','get',{key:'asoc-solitaire.save.v1'})).value));
const insets=()=>page.evaluate(()=>window.Capacitor.nativePromise('SolitaireWindow','insets',{}));
async function capture(stage){const native=await insets(),css=await page.evaluate(()=>({viewport:[innerWidth,innerHeight],scale:devicePixelRatio,screen:document.querySelector('#app').dataset.screen,immersive:document.documentElement.dataset.immersive,ime:document.documentElement.dataset.ime,safe:Object.fromEntries(['top','right','bottom','left'].map(edge=>[edge,parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--native-safe-'+edge))||0])),background:getComputedStyle(document.querySelector('#app')).background,homeCreamStart:getComputedStyle(document.querySelector('#app')).getPropertyValue('--home-cream-start'),banner:document.querySelector('#banner-slot').getBoundingClientRect().toJSON()}));record(stage,{native,css,window:adb('shell','dumpsys','window').split('\n').filter(l=>/mCurrentFocus|mFocusedApp/.test(l))});screenshot(stage);return {native,css};}
async function hiddenBars(stage){for(let n=0;n<40;n++){if(!(await insets()).barsVisible)break;await pause(100);}const current=await capture(stage);assert.equal(current.native.barsVisible,false,'Own Activity must restore immersive');assert.equal(current.native.webY,0,'WebView background must reach the physical top edge without decor padding');const scale=current.native.webWidth/current.css.viewport[0];assert(Math.abs(current.css.safe.top-Math.max(0,current.native.top-current.native.webY)/scale)<1,'Measured native/CSS top without double scale');return current;}
async function home(){if(await page.locator('#home-play').isVisible())return;await nativeTap(page,'#menu');await nativeTap(page,'#levels-open');await page.waitForFunction(()=>document.querySelector('#app').dataset.screen==='home');}
async function game(){if(await page.locator('#home-play').isVisible())await nativeTap(page,'#home-play');await page.waitForSelector('#game-root[data-dealing="0"]');}
async function setReduced(value){
 await nativeTap(page,'#menu');await page.waitForSelector('#settings[open]');
 // Raw CDP input does not wait for the opening sheet to stop moving. Use
 // Playwright's read-only actionability trial before the real checkbox touch.
 const control=page.locator('#reduced');await control.click({trial:true});
 if(await control.isChecked()!==value)await nativeTap(page,control);
 await page.waitForFunction(expected=>document.documentElement.dataset.reduced===String(expected),value,{timeout:10000});
 assert.equal((await saved()).settings.reducedMotion,value,'Actual native preference must persist before sampling');
 record('actual-reduced-motion-setting',{value,checked:await control.isChecked(),persisted:true});
 await nativeTap(page,'#settings-done');await page.waitForSelector('#settings',{state:'hidden'});
}
async function livePoint(id,location){const cdp=await page.context().newCDPSession(page);try{const proto=await cdp.send('Runtime.evaluate',{expression:'Object.prototype'}),objects=await cdp.send('Runtime.queryObjects',{prototypeObjectId:proto.result.objectId});const r=await cdp.send('Runtime.callFunctionOn',{objectId:objects.objects.objectId,returnByValue:true,arguments:[{value:{id,location}}],functionDeclaration:`function({id,location}){const s=this.find(s=>s&&Object.prototype.hasOwnProperty.call(s,'views')&&s.views instanceof Map&&s.world&&s.options?.deal);if(!s)throw Error('No production scene');let p;if(id){p=s.metrics.poses.find(p=>p.id===id);if(!p)throw Error('No actual visible pose');const cover=s.metrics.poses.filter(q=>q.depth>p.depth&&q.x===p.x&&q.y>=p.y&&q.y<p.y+s.cardH).sort((a,b)=>a.y-b.y)[0];p={x:p.x,y:cover?(p.y+cover.y)/2-s.cardH/2:p.y};}else p=location.kind==='stock'?s.metrics.stock:s.metrics.targets.find(t=>t.location.kind===location.kind&&t.location.index===location.index);const c=s.sys.game.canvas.getBoundingClientRect(),z=c.width/s.scale.width,m=s.world.getWorldTransformMatrix();return{x:c.x+(m.a*p.x+m.c*p.y+m.tx)*z,y:c.y+(m.b*p.x+m.d*p.y+m.ty)*z};}`});return r.result.value;}finally{await cdp.detach();}}
async function gesture(from,to,drag){if(!drag){await nativeTouch(page,from.x,from.y);await nativeTouch(page,to.x,to.y);return;}const cdp=await page.context().newCDPSession(page);try{await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...from,id:1}]});for(let n=1;n<=12;n++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:from.x+(to.x-from.x)*n/12,y:from.y+(to.y-from.y)*n/12,id:1}]});await pause(16);}await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}finally{await cdp.detach();}}
async function boardEquals(expected){for(let n=0;n<60;n++){const value=await saved();if(JSON.stringify(value.attempt.board)===JSON.stringify(expected))return value;await pause(150);}assert.deepEqual((await saved()).attempt.board,expected);}
function cpu(){const pid=adb('shell','pidof',pkg).split(' ')[0],raw=adb('shell',`run-as ${pkg} cat /proc/${pid}/stat`),fields=raw.slice(raw.lastIndexOf(')')+2).split(' ');return {pid,ticks:Number(fields[11])+Number(fields[12]),raw};}
async function motionSample(label){const videoPath='/sdcard/r255-home-'+label+'.mp4',video=spawn('adb',['shell','screenrecord','--time-limit','12',videoPath]);try{adb('shell','dumpsys','gfxinfo',pkg,'reset');let first;try{first=cpu();}catch(error){record('cpu-probe-unavailable',{reason:String(error)});}const start=performance.now(),frames=await page.evaluate(()=>new Promise(resolve=>{const times=[];let previous=performance.now(),start=previous;function frame(now){times.push(now-previous);previous=now;if(now-start<8000)requestAnimationFrame(frame);else{const sorted=times.slice(1).sort((a,b)=>a-b);resolve({frames:sorted.length,mean:sorted.reduce((a,b)=>a+b,0)/sorted.length,p95:sorted[Math.floor(sorted.length*.95)],max:sorted.at(-1),emblem:getComputedStyle(document.querySelector('.linked-emblem')).transform,playing:document.querySelector('#app').dataset.homeMotion});}}requestAnimationFrame(frame);}));let last,clock;try{last=cpu();clock=Number(adb('shell','getconf','CLK_TCK'));}catch{}const elapsed=(performance.now()-start)/1000;writeFileSync(out+'/gfx-'+label+'.txt',adb('shell','dumpsys','gfxinfo',pkg,'framestats'));record('android-home-motion-'+label,{instrumentedRaf:true,frames,elapsed,cpuTicks:first&&last?last.ticks-first.ticks:null,clockTicksPerSecond:clock||null,cpuOneCorePercent:first&&last&&clock?(last.ticks-first.ticks)/clock/elapsed*100:null});}finally{video.kill('SIGINT');await pause(700);adb('pull',videoPath,out+'/home-'+label+'.mp4');}}
try{
 await connect();const manifest=await page.evaluate(()=>fetch('/release-manifest.json').then(r=>r.json()));assert.equal(manifest.packageId,pkg);assert.equal(manifest.sdkMode,'test');assert.equal(manifest.fixtureNavigation,false);assert.equal(manifest.archivedCampaign,false);assert(manifest.androidVersionCode>63);assert.equal(manifest.issuancePolicy.version,'rc255-v1');assert.equal(manifest.issuancePolicy.start,1);assert.equal(manifest.issuancePolicy.checkpoint,false);assert.equal(manifest.campaignPlaytest,undefined);assert.equal(manifest.commit,productCommit,'Installed signed product revision');
 const cold=await saved();assert.equal(cold.profile.coins,100);assert.equal(cold.platform?.completedCampaign.length??0,0);record('fresh-L1',{manifest:{commit:manifest.commit,version:manifest.gameVersion,code:manifest.androidVersionCode,policy:manifest.issuancePolicy},dealId:cold.attempt.dealId,coins:cold.profile.coins,completed:0});
 await home();await hiddenBars('fresh-L1-home');await motionSample('enabled');
 await setReduced(true);await motionSample('reduced');assert.equal(await page.locator('html').getAttribute('data-reduced'),'true');await setReduced(false);
 await game();await page.locator('#level-number').waitFor({state:'visible'});assert.equal((await page.locator('#level-number').innerText()).trim(),'Уровень 1');await hiddenBars('fresh-L1-game-FTUE');
 // One real Back must settle its native dispatch and the accepted sheet exit.
 // Never synthesize a dialog close or a second Back to satisfy this check.
 await nativeTap(page,'#menu');await page.waitForSelector('#settings[open]');
 const panel=await page.locator('#settings').evaluate(el=>{const box=el.getBoundingClientRect();return{box:box.toJSON(),tail:box.bottom-Math.max(...[...el.children].map(child=>child.getBoundingClientRect().bottom))};});
 record('actual-native-panel-fit',panel);assert(panel.tail<=8,'Pause panel must fit its contents without an empty stretched tail');
 await capture('settings');adb('shell','input','keyevent','4');await page.waitForSelector('#settings',{state:'hidden',timeout:5000});assert.equal(await page.locator('#settings').isVisible(),false);await hiddenBars('settings-Back-return');
 const wm=adb('shell','wm','size').match(/Physical size: (\d+)x(\d+)/);
 assert(wm);
 const width=Number(wm[1]),height=Number(wm[2]);
 adb('shell','input','swipe',String(width/2|0),'0',String(width/2|0),String(Math.round(height*.12)),'250');
 // Transient overlays are drawn by SystemUI without changing the app's stable
 // WindowInsets visibility. Capture DisplayPolicy/InsetsPolicy as well as the pixels.
 const displaying=adb('shell','dumpsys','window');
 const reveal=await capture('transient-bars-reveal');
 writeFileSync(out+'/transient-window.txt',displaying);
 const transient=displaying.split('\n').filter(line=>/mShowingTransientTypes=/.test(line));
 const transientVisible=transient.some(line=>/\b(statusBars|navigationBars)\b/.test(line) ||
   /mShowingTransientTypes=(?:[1-9]\d*|0x0*[1-9a-f][0-9a-f]*)\b/i.test(line));
 assert(reveal.native.barsVisible||transientVisible||/mCurrentFocus=.*NotificationShade/.test(displaying),
   'Actual transient system bars must be observed in WindowInsets or SystemUI window state');
 adb('shell','input','keyevent','4');
 await hiddenBars('transient-return');
 if(await page.locator('#settings').isVisible())adb('shell','input','keyevent','4');
 adb('shell','input','keyevent','3');await pause(500);adb('shell','monkey','-p',pkg,'-c','android.intent.category.LAUNCHER','1');await pause(500);await hiddenBars('foreground-return');
 const overlay=adb('shell','cmd','overlay','list');writeFileSync(out+'/overlays.txt',overlay);
 for(const name of ['com.android.internal.systemui.navbar.threebutton','com.android.internal.systemui.navbar.gestural'])if(overlay.includes(name)){
  const before=await saved();adb('shell','cmd','overlay','enable-exclusive','--category',name);await pause(800);await reconnectConfiguration(before);await hiddenBars(name.endsWith('gestural')?'gesture-navigation':'three-button-navigation');
 }else record('navigation-mode-BLOCKED',{name,reason:'Overlay absent from this emulator image'});
 const cutout=overlay.split('\n').map(l=>l.trim().split(' ').at(-1)).find(n=>n?.includes('display.cutout.emulation.tall'));
 if(cutout){const before=await saved();adb('shell','cmd','overlay','enable',cutout);await pause(700);await reconnectConfiguration(before);await hiddenBars('cutout');adb('shell','cmd','overlay','disable',cutout);await pause(500);await reconnectConfiguration(before);}else record('cutout-overlay-BLOCKED',{reason:'Tall cutout overlay absent; actual device insets still recorded'});
 const hardwareIme=adb('shell','settings','get','secure','show_ime_with_hard_keyboard');
 adb('shell','settings','put','secure','show_ime_with_hard_keyboard','1');
 try{
  const keyboard=adb('shell','settings','get','secure','default_input_method');
  assert(keyboard&&keyboard!=='null','An enabled emulator IME is required');
  await page.evaluate(()=>{
   const input=document.createElement('input');
   input.id='ci-ime-probe';input.type='text';input.setAttribute('aria-label','CI-only real IME geometry probe');
   Object.assign(input.style,{position:'fixed',top:'100px',left:'30px',width:'200px',height:'48px',zIndex:'10000',fontSize:'16px'});
   document.body.append(input);
  });
  await nativeTap(page,'#ci-ime-probe');
  await page.waitForFunction(()=>document.activeElement?.id==='ci-ime-probe',undefined,{timeout:5000});
  for(let elapsed=0;elapsed<6000&&!((await insets()).imeVisible);elapsed+=200)await pause(200);
  const ime=await capture('real-IME-QA-probe');
  if(!ime.native.imeVisible)writeFileSync(out+'/input-method.txt',adb('shell','dumpsys','input_method'));
  assert.equal(ime.native.imeVisible,true,'A focused test field must actually open the configured on-screen keyboard');
  adb('shell','input','keyevent','4');
  for(let elapsed=0;elapsed<6000&&(await insets()).imeVisible;elapsed+=200)await pause(200);
  assert.equal((await insets()).imeVisible,false,'Back must close the on-screen keyboard');
 }finally{
  await page.evaluate(()=>document.querySelector('#ci-ime-probe')?.remove());
  if(hardwareIme==='null')adb('shell','settings','delete','secure','show_ime_with_hard_keyboard');
  else adb('shell','settings','put','secure','show_ime_with_hard_keyboard',hardwareIme);
 }
 await hiddenBars('IME-return');
 for(const item of fixtures.ordered??[]){
  await browser.close();browser=undefined;installNativeFixture(pkg,item.save,record);await connect();await game();
  for(const [kind,action,pressed,expected]of [['full',item.full,item.ids[0],item.afterFull],['front',item.front,item.ids.at(-1),item.afterFront]]){
   await gesture(await livePoint(pressed),await livePoint(null,action.to),kind==='full');const actual=await boardEquals(expected);assert.equal(actual.attempt.board.movesLeft,item.save.attempt.board.movesLeft-1);await capture('ordered-'+item.ids.length+'-'+kind);await nativeTap(page,'#undo');await boardEquals(item.save.attempt.board);record('actual-ordered-input',{size:item.ids.length,kind,ids:kind==='full'?item.ids:[item.ids.at(-1)],oneMove:true,undoRestored:true});await pause(350);
  }
 }
 await browser.close();browser=undefined;installNativeFixture(pkg,fixtures.sdk.save,record);await connect();await home();await hiddenBars('new-A15-SDK-fixture-Home');
 const coexistence=JSON.parse(readFileSync('.recording/issue255/coexistence-before.json','utf8'));
 const retainedA=adb('shell',`run-as ${coexistence.packageId} cat ${nativeStatePath}`);assert.equal(createHash('sha256').update(retainedA).digest('hex'),coexistence.sha256,'Installing/using RC must not alter the separately installed A native save');record('installed-A-unchanged',{...coexistence,unchanged:true});
 record('result',{status:'PASS_OBSERVED_API36_WINDOW_AND_INPUT',orderedCases:(fixtures.ordered?.length??0)*2,physicalAndroid:'NOT_TESTED',sdk:'Separate real SDK recorder follows; no mock callbacks'});
}catch(error){record('failure',{reason:String(error),stack:error?.stack});try{screenshot('failure');}catch{}process.exitCode=1;}
finally{if(browser)await browser.close().catch(()=>{});}
