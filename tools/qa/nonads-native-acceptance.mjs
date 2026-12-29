import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { androidWebView, nativeTap, nativeTouch } from './pf253-android-webview.mjs';
import { adb, installNativeFixture, nativeStatePath } from './native-canonical-fixture.mjs';
import { savedOpeningMove, enterOpening } from './android-opening-checks.mjs';
import { activeNotification } from './notification-records.mjs';

const pkg = 'com.danilah.asocsolitair.debug.rc';
const activity = pkg + '/com.danilah.asocsolitair.MainActivity';
const scenario = process.env.ASOC_NONADS_SCENARIO;
assert(['collection','daily','navigation'].includes(scenario), 'Select one isolated scenario');
const out = '.recording/nonads-native/' + scenario;
mkdirSync(out, {recursive:true});
const events = [];
function log(stage, fields={}) {
  events.push({stage,...fields}); writeFileSync(out+'/events.json',JSON.stringify(events,null,2));
}
function screenshot(name) {
  writeFileSync(out+'/'+name+'.png',execFileSync('adb',['exec-out','screencap','-p'],{maxBuffer:16*1024*1024}));
}
async function until(fn, message, ms=20000) {
  const stop=Date.now()+ms;
  do { const v=await fn(); if(v) return v; await new Promise(r=>setTimeout(r,200)); } while(Date.now()<stop);
  throw Error(message);
}
const apk=process.env.ASOC_QA_APK;
assert(apk && /^[0-9a-f]{40}$/.test(process.env.ASOC_QA_APK_COMMIT??''));
assert(/^\d+$/.test(process.env.ASOC_QA_APK_CODE??''));
assert.equal(adb('shell','getprop','ro.kernel.qemu'),'1');
const manifest=JSON.parse(execFileSync('unzip',['-p',apk,'assets/public/release-manifest.json'],{encoding:'utf8'}));
assert.equal(manifest.commit,process.env.ASOC_QA_APK_COMMIT);
assert.equal(manifest.androidVersionCode,Number(process.env.ASOC_QA_APK_CODE));
const installed=adb('shell','pm','path',pkg).split('\n')[0].replace(/^package:/,'');
assert(installed.startsWith('/data/app/'));
const sha=execFileSync('sha256sum',[apk],{encoding:'utf8'}).split(/\s+/)[0];
assert.equal(adb('shell','sha256sum',installed).split(/\s+/)[0],sha);
log('exact installed signed APK',{commit:manifest.commit,code:manifest.androidVersionCode,sha});
const fixture=JSON.parse(readFileSync(process.env.ASOC_NATIVE_FIXTURES,'utf8')).collection235;
const {openingMove}=await import(pathToFileURL(resolve(process.env.ASOC_OPENING_ROUTE)));
let browser,page;
const read=()=>JSON.parse(adb('shell','run-as',pkg,'cat',nativeStatePath));
const nativeSaved=async()=>JSON.parse((await page.evaluate(()=>window.Capacitor.nativePromise('SolitaireStorage','get',{key:'asoc-solitaire.save.v1'}))).value);
const tap=sel=>nativeTap(page,sel);
const visible=sel=>page.locator(sel).waitFor({state:'visible',timeout:20000});
const back=()=>adb('shell','input','keyevent','KEYCODE_BACK');
async function connect(){
  adb('shell','am','start','-W','-n',activity);
  browser=await androidWebView(pkg,log,{outDir:out,nativeControls:true,readyTimeout:45000});
  page=browser.contexts().flatMap(c=>c.pages()).find(p=>/^https?:\/\/localhost/.test(p.url()));
  assert(page); await page.waitForSelector('#app[data-ready=true]',{timeout:60000});
  if(await page.locator('#daily-reminder-dialog[open]').isVisible()) await tap('#daily-reminder-decline');
}
async function forceStop(){
  const pid=adb('shell','pidof '+pkg+' || true'); assert.match(pid,/^\d+$/);
  await browser.close(); browser=undefined;
  adb('shell','am','force-stop',pkg);
  assert.equal(adb('shell','pidof '+pkg+' || true'),'');
  log('actual process force-stopped',{pid});
  await connect();
}
function assertAttempt(a,b) {
  for(const k of ['id','dealId','board','undo']) assert.deepEqual(a?.[k],b?.[k],k);
}
function assertDurable(a,b){
  assertAttempt(a.attempt,b.attempt);
  assert.deepEqual(a.parked,b.parked);
  assert.deepEqual(a.profile,b.profile);
  assert.deepEqual(a.settings,b.settings);
  assert.deepEqual(a.events?.collections,b.events?.collections);
}
async function home(){
  if(await page.locator('#home-play').isVisible()) return;
  if(await page.locator('#result[open]').isVisible()) await tap('#result-home');
  else { await tap('#menu'); await visible('#settings[open]'); await tap('#levels-open'); }
  await visible('#home-play');
}
async function realMove(index){
  const before=await nativeSaved();
  const move=openingMove(before,await page.locator('#game-root').boundingBox(),index);
  for(const pt of move.points) await nativeTouch(page,pt.x,pt.y);
  return await until(async()=>{const after=await nativeSaved();return savedOpeningMove(before,after,move.board)&&after},'Actual input did not commit expected move');
}
try {
  // Existing canonical QA seed, never fabricated production save or wallet.
  installNativeFixture(pkg,fixture.save,log);
  await connect();
  if(scenario==='collection'){
    await enterOpening(page,nativeTap);
    const won=await realMove(fixture.lastMove);
    assert.equal(won.attempt.board.phase,'won');
    await visible('#result[data-larets][open]');
    await tap('#larets-puzzles'); await visible('#collection-album[open]');
    assert.equal(await page.locator('#collection-balance b').textContent(),'20');
    let balance=20; const costs=[1,1,2,2,3,3];
    for(let i=0;i<costs.length;i++){
      await tap('#collection-part-'+i); balance-=costs[i];
      await until(async()=>await page.locator('#collection-balance b').textContent()===String(balance),'Fragment spent once');
    }
    await until(async()=>await page.locator('#collection-frame').getAttribute('data-phase')==='complete','Painting did not complete');
    screenshot('completed-before-save');
    const preClaim=read();
    await tap('#collection-action');
    const claimed=await until(()=>{const v=read();return v.profile.coins===preClaim.profile.coins+100&&v},'Collection claim not committed');
    screenshot('saved-painting');
    await forceStop(); const reloaded=read(); assertDurable(claimed,reloaded);
    await home(); await tap('#menu-collection'); await tap('#collection-gallery-open'); await visible('#collection-gallery[open]');
    screenshot('gallery-after-force-stop');
    assert.equal(read().profile.coins,claimed.profile.coins);
    assert.deepEqual(read().events.collections,claimed.events.collections);
    log('collection completion/reward persisted across real force-stop',{balance,coins:claimed.profile.coins});
  } else if(scenario==='daily'){
    await home(); const campaign=read().attempt;
    await tap('#menu-events'); await tap('#calendar-open'); await visible('#calendar[open]');
    await tap('#cozy-calendar-play'); await visible('#play-screen:not([hidden])');
    await page.waitForSelector('#game-root[data-dealing="0"]');
    const daily=await until(()=>{const s=read();return s.attempt.daily&&s},'Daily switch not committed');
    assertAttempt(campaign,daily.parked.campaign);
    const played=await realMove(0); assert(played.attempt.daily);
    const committed=read(); assertAttempt(campaign,committed.parked.campaign);
    screenshot('daily-before-force-stop');
    await forceStop(); assertDurable(committed,read());
    await home(); await tap('#home-play'); await visible('#play-screen:not([hidden])');
    const restored=await until(()=>{const s=read();return !s.attempt.daily&&s},'Campaign resume not committed');
    assertAttempt(campaign,restored.attempt); assertAttempt(committed.attempt,restored.parked.daily);
    screenshot('campaign-resumed'); log('daily/campaign independent saved attempts restored',{day:committed.attempt.daily.dayId});
  } else {
    await home();
    const before=read();
    await tap('#menu'); await visible('#settings[open]');
    await tap('#privacy-open'); await visible('#privacy-dialog[open]');
    const privacy=await page.locator('#privacy-copy').innerText(); assert(privacy.trim());
    screenshot('privacy'); back(); await visible('#settings[open]');
    assert.equal(await page.locator('#privacy-dialog[open]').count(),0);
    await tap('#notification-settings-open'); await visible('#notification-settings[open]');
    // Test actual master option, no synthetic DOM change. With no grant UI can show native prompt; do not enable silently here.
    const initiallyEnabled=await page.locator('#notification-master').isChecked();
    if(initiallyEnabled){
      await tap('#notification-master');
      await until(()=>read().notifications?.enabled===false,'Master off did not commit');
      await until(()=>{let xml='';try{xml=adb('shell','run-as',pkg,'cat','shared_prefs/solitaire_notifications_v1.xml')}catch{}return !Number(xml.match(/name="due" value="(\d+)"/)?.[1]??0)&&!activeNotification(adb('shell','dumpsys','notification','--noredact'),pkg)},'Opt-out did not clear notification schedule');
      log('actual master opt-out confirmed');
    } else log('master opt-out not exercised: canonical seed already off',{status:'NOT_EXERCISED'});
    screenshot('notification-settings'); back(); await visible('#settings[open]');
    assert.equal(await page.locator('#notification-settings[open]').count(),0);
    back(); await visible('#home-play');
    assert.equal(await page.locator('dialog[open]').count(),0);
    const after=read(); assertAttempt(before.attempt,after.attempt); assert.deepEqual(before.profile,after.profile); assert.deepEqual(before.parked,after.parked);
    screenshot('back-home'); log('real nested Android Back privacy/notifications returned without mutation');
  }
} catch(error) {log('failure',{message:String(error)});try{screenshot('failure')}catch{}throw error;}
finally{await browser?.close();}
