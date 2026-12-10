import {androidWebView,enterNativeCampaign,nativeTap,nativeTouch} from './pf253-android-webview.mjs';
import {execFileSync} from 'node:child_process';
import {mkdirSync,writeFileSync,readdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {installNativeFixture} from './native-canonical-fixture.mjs';
const upgradeCase=process.env.ASOC_UPGRADE_CASE??'azur';
const oldVersion=Number(process.env.ASOC_UPGRADE_FROM_CODE??62);
const pendingUpgrade=process.env.ASOC_VERIFY_PENDING_UPGRADE==='1';
const existingNotifications=upgradeCase==='code88'&&oldVersion>=90;
const out=process.env.ASOC_NATIVE_OUT??'.recording/pf253-upgrade',pkg=process.env.ASOC_NATIVE_PACKAGE??'com.danilah.asocsolitair.debug.azur';mkdirSync(out,{recursive:true});
const captureOptions={maxBuffer:32*1024*1024,timeout:30000};
const adb=(...args)=>execFileSync('adb',args,{...captureOptions,encoding:'utf8'}).trim();
const report={packageId:pkg,events:[]};
const event=(name,details)=>{report.events.push({name,time:new Date().toISOString(),...details});writeFileSync(out+'/upgrade.json',JSON.stringify(report,null,2));};
const files=dir=>readdirSync(dir,{withFileTypes:true}).flatMap(f=>f.isDirectory()?files(join(dir,f.name)):[join(dir,f.name)]);
let browser,page;
async function connect(){
  adb('shell','monkey','-p',pkg,'-c','android.intent.category.LAUNCHER','1');
  let pid='';for(let i=0;i<30&&!pid;i++){try{pid=adb('shell','pidof',pkg);}catch{}if(!pid)await new Promise(r=>setTimeout(r,1000));}
  if(!pid)throw Error('BLOCKED_DEVICE: app process unavailable');
  await capture('device-before-cdp-'+Date.now());
  browser=await androidWebView(pkg,event,{outDir:out});
  page=browser.contexts().flatMap(c=>c.pages()).find(p=>/^https?:\/\/localhost(?:[/:]|$)/.test(p.url()))??browser.contexts()[0].pages()[0];await page.waitForSelector('#app[data-ready=true]',{timeout:60000});
}
async function saved(){return page.evaluate(async()=>{
  const {value}=await window.Capacitor.nativePromise('SolitaireStorage','get',{key:'asoc-solitaire.save.v1'});
  if(!value)throw Error('No canonical native save');return JSON.parse(value);
});}
async function capture(name){writeFileSync(out+'/'+name+'.png',execFileSync('adb',['exec-out','screencap','-p'],captureOptions));}
try{
  try { await connect(); }
  catch (error) {
    const startup = report.events.findLast(row => row.name === 'webview-startup-state');
    if (oldVersion !== 71 || !startup?.shape || startup.shape.ready ||
        startup.shape.documentState !== 'complete' || startup.shape.fatal ||
        !startup.focus?.includes(pkg + '/')) throw error;
    writeFileSync(out + '/baseline-startup-logcat.txt', adb('logcat', '-d', '-t', '1500'));
    event('baseline-startup-relaunch', { versionCode: oldVersion, retainsData: true });
    adb('shell','am','force-stop',pkg);
    await connect();
  }
  assert.equal(Number(adb('shell','dumpsys','package',pkg).match(/versionCode=(\d+)/)?.[1]),oldVersion);let cold=await saved();assert.equal(cold.profile.coins,100);assert.equal(cold.platform?.completedCampaign.length??0,upgradeCase==='azur'?80:0);
  event('old-fresh-start',{version:adb('shell','dumpsys','package',pkg).match(/versionCode=\d+[^\n]*/)?.[0],dealId:cold.attempt.dealId,wallet:cold.profile.coins,completed:upgradeCase==='azur'?80:0});
  if(process.env.ASOC_NATIVE_FIXTURES){
    const fixtures=JSON.parse(readFileSync(process.env.ASOC_NATIVE_FIXTURES,'utf8')),fixture=fixtures[upgradeCase];assert(fixture);assert.equal(fixture.packageId,pkg);
    if(existingNotifications)fixture.save.notifications={
      version:1,enabled:true,explicitDaily:true,sound:false,permission:'unknown',
      categories:{daily:true,timed:false,rewards:true,return:true},
      guide:{shown:1,lastAt:0,answer:'enabled',qualifiedAt:0},
      lastPlay:0,playDays:[],lastGiftClaimAt:0,workshopSeen:0,
    };
    await browser.close();browser=undefined;installNativeFixture(pkg,fixture.save,event);await connect();cold=await saved();
    assert.equal(cold.attempt.dealId,fixture.save.attempt.dealId);assert.deepEqual(cold.parked?.daily?.board,fixture.save.parked?.daily?.board);
    event('old-canonical-active-and-parked-loaded',{dealId:cold.attempt.dealId,parkedId:cold.parked?.daily?.dealId,canonicalFixture:true});
  }
  await enterNativeCampaign(page);
  await page.waitForSelector('#game-root[data-dealing="0"]');
  await page.waitForTimeout(1000);
  const r=await page.locator('#game-root').boundingBox();await nativeTouch(page,r.x+r.width*.87,r.y+r.height*.12);
  let before=cold;for(let i=0;i<30;i++){before=await saved();if(before.attempt.board.stock.length===cold.attempt.board.stock.length-1)break;await page.waitForTimeout(200);}
  assert.equal(before.attempt.board.stock.length,cold.attempt.board.stock.length-1,'Old A accepts a real draw before upgrade');assert.equal(before.attempt.undo.length,1);
  await capture('before-update');writeFileSync(out+'/before-save.json',JSON.stringify(before));
  await browser.close();browser=undefined;
  let receipt;
  if(pendingUpgrade){
    adb('shell','am','force-stop',pkg);
    receipt={schema:1,id:`upgrade${oldVersion}-pending-receipt`,placement:'hint',attempt:before.attempt.id,dealId:before.attempt.dealId,mode:'campaign'};
    execFileSync('adb',['shell',`run-as ${pkg} sh -c 'cat > no_backup/solitaire-earned-v1.json'`],{
      input:JSON.stringify(receipt),timeout:30000,
    });
    event('pre-upgrade-durable-pending-receipt',{id:receipt.id,exactAttempt:receipt.attempt,mode:receipt.mode});
  }
  const apk=files(process.env.ASOC_UPGRADE_NEW_DIR??'.recording/pf253-apk').find(p=>p.endsWith('/app-debug.apk'));assert(apk);
  event('install-update',{apkSHA256:createHash('sha256').update(readFileSync(apk)).digest('hex'),result:adb('install','-r',apk)});
  await connect();let after=await saved();
  if(receipt){
    for(let i=0;i<40&&!after.platform?.receipts.includes(receipt.id);i++){
      await page.waitForTimeout(250);after=await saved();
    }
    assert.equal(after.platform?.receipts.filter(id=>id===receipt.id).length,1);
    assert.equal(after.dailyReminder?.enabled??false,false);
  }
  await capture('after-update');
  assert.equal(after.attempt.id,before.attempt.id);assert.equal(after.attempt.dealId,before.attempt.dealId);
  for(const key of ['board','undo','issuance','stockRestores','stockRestoreUndo'])assert.deepEqual(after.attempt[key],before.attempt[key],key+' survives native APK upgrade');
  assert.deepEqual(after.profile,receipt?{...before.profile,hints:before.profile.hints+2}:before.profile);assert.deepEqual(after.parked,before.parked);assert.deepEqual(after.settings,before.settings);
  const version=adb('shell','dumpsys','package',pkg).match(/versionCode=(\d+)/)?.[1];assert(Number(version)>oldVersion);
  if(['heritage','code84','code85','code86','code87','code88'].includes(upgradeCase)){
    for(const key of ['completedCampaign','continuedAttempts'])assert.deepEqual(after.platform?.[key],before.platform?.[key],key+' survives native APK upgrade');
    if(!receipt)assert.deepEqual(after.platform?.receipts,before.platform?.receipts);
    else assert.deepEqual(after.platform?.receipts.filter(id=>id!==receipt.id),before.platform?.receipts??[]);
    const manifest=await page.evaluate(()=>fetch('/release-manifest.json').then(r=>r.json()));
    assert.equal(manifest.issuancePolicy.earlyTopics.version,'heritage-v1');
    if(['code84','code85','code86','code87','code88'].includes(upgradeCase)){
      assert.deepEqual(after.platform?.bonusSlotCredits,before.platform?.bonusSlotCredits);
      assert.deepEqual(after.dailyBonus,before.dailyBonus);
      assert.equal(manifest.gameplayPolicy.version,'prerelease267-v1');
      assert.equal(manifest.gameplayPolicy.hybridBank.version,'hybrid267-r1');
    }
    if(upgradeCase==='code86'||upgradeCase==='code87'||upgradeCase==='code88'){
      await nativeTap(page,'#menu');
      if (!await page.locator('#appearance-settings').isVisible()) await nativeTap(page,'#pause-options > summary');
      await nativeTap(page,'#appearance-settings');
      assert.equal(await page.locator('[data-cosmetic=linen]').getAttribute('data-locked'),null);
      assert.equal(await page.locator('[data-cosmetic=rowan]').getAttribute('data-locked'),'');
      if(upgradeCase==='code87'||upgradeCase==='code88'){
        assert.equal(await page.locator('#appearance-preview').getAttribute('data-cozy'),'linen');
        assert(await page.locator('#appearance-preview .workshop-card').count()>0);
      }
      await nativeTap(page,'#appearance-done');
      const close=page.locator('#settings-done');
      if(await close.isVisible())await nativeTap(page,close);
      event('cozy-migration-PASS',{firstClears:8,linenAvailable:true,rowanLocked:true});
    }
  }
  if(upgradeCase==='code88'){
    const migrated=after.notifications;
    assert.equal(migrated.version,1);
    if(existingNotifications){
      assert.deepEqual(migrated.categories,before.notifications.categories);
      assert.equal(migrated.explicitDaily,before.notifications.explicitDaily);
      assert.equal(migrated.enabled,before.notifications.enabled);
      assert.equal(migrated.sound,before.notifications.sound);
      assert.equal(migrated.categories.rewards,true);
      assert.equal(migrated.categories.return,true);
    }else{
      assert.equal(migrated.explicitDaily,before.dailyReminder?.enabled===true);
      assert.equal(migrated.categories.timed,before.events?.treasure?.reminders===true);
      assert.equal(migrated.categories.rewards,false);
      assert.equal(migrated.categories.return,false);
    }
    assert.equal(after.notificationProjection.revision,after.revision);
    event('notification-preferences-migration-PASS',{oldVersion,explicitDaily:migrated.explicitDaily,categories:migrated.categories,sound:migrated.sound});
  }
  event('upgrade-PASS',{versionCode:Number(version),sameAttempt:true,sameDeal:true,sameBoard:true,sameUndo:true,sameProfile:true,sameParked:true,sameSettings:true,earnedPendingGrant:receipt?2:0});
  await enterNativeCampaign(page);
  await page.waitForSelector('#game-root[data-dealing="0"]');
  await nativeTap(page,'#undo');
  let undone=after;for(let i=0;i<30;i++){undone=await saved();if(!undone.attempt.undo.length)break;await page.waitForTimeout(200);}
  assert.deepEqual(undone.attempt.board,cold.attempt.board);await capture('undo-after-update');event('retained-Undo-PASS',{undo:undone.attempt.undo.length,stock:undone.attempt.board.stock.length});
}catch(error){event('failure',{status:String(error).includes('BLOCKED_DEVICE')?'BLOCKED_DEVICE':'FAIL',reason:String(error)});process.exitCode=1;}
finally{
 if(browser){const closed=await Promise.race([browser.close().then(()=>true).catch(()=>false),new Promise(r=>setTimeout(()=>r(false),5000))]);if(!closed){event('recorder-cleanup-timeout',{applicationDataUntouched:true});process.exitCode=1;}}
 process.exit(process.exitCode??0);
}
