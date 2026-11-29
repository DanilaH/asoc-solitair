// Actual installed WebView + real Yandex demo SDK. No bridge mocks or synthetic rewards.
import {androidWebView,nativeTap,nativeTouch} from './pf253-android-webview.mjs';
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const out='.recording/pf253-native'; mkdirSync(out,{recursive:true});
const pkg='com.danilah.asocsolitair.debug.azur';
const adb=(...args)=>execFileSync('adb',args,{encoding:'utf8'}).trim();
const rows=[]; const record=(stage,data)=>{rows.push({stage,time:new Date().toISOString(),...data});writeFileSync(out+'/events.json',JSON.stringify(rows,null,2));};
const log=spawn('adb',['logcat','-v','epoch','SolitaireAds:D','Ads:D','chromium:E','AndroidRuntime:E','*:S']);
let logs='';log.stdout.on('data',data=>{logs+=data;writeFileSync(out+'/logcat.txt',logs);});
let browser,recording;
try {
  adb('shell','monkey','-p',pkg,'-c','android.intent.category.LAUNCHER','1');
  let pid=''; for(let i=0;i<30&&!pid;i++){try{pid=adb('shell','pidof',pkg);}catch{}if(!pid)await new Promise(r=>setTimeout(r,1000));}
  if(!pid)throw Error('BLOCKED_DEVICE: installed application did not start');
  recording=spawn('adb',['shell','screenrecord','--time-limit','180','/sdcard/pf253-demo.mp4']);
  writeFileSync(out+'/device-before-cdp.png',execFileSync('adb',['exec-out','screencap','-p']));
  browser=await androidWebView(pkg,record);
  const page=browser.contexts().flatMap(c=>c.pages()).find(p=>/^https?:\/\/localhost(?:[/:]|$)/.test(p.url()))??browser.contexts()[0].pages()[0];
  page.on('console',message=>{if(/^coffee\s/.test(message.text()))record('coffee-js',{message:message.text()});});
  await page.waitForSelector('#app[data-ready=true]',{timeout:60000});
  const native=(method,args={})=>page.evaluate(async({method,args})=>{
    // Use the plugin already registered by the application, never replace it.
    return await window.Capacitor.nativePromise('SolitaireAds',method,args);
  },{method,args});
  record('identity',{status:await native('status'),banner:await native('bannerDiagnostics')});
  const capture=async(stage)=>{
    record(stage,{banner:await native('bannerDiagnostics'),status:await native('status'),
      ui:await page.locator('#app').evaluate(el=>({screen:el.dataset.screen,teaching:el.dataset.lesson,ready:el.dataset.ready}))});
    writeFileSync(out+'/'+stage+'-device.png',execFileSync('adb',['exec-out','screencap','-p']));
    await page.screenshot({path:out+'/'+stage+'-webview.png'});
  };
  await capture('cold-start'); if(await page.locator('#home-play').isVisible())await nativeTap(page,'#home-play');
  await page.waitForTimeout(2500);
  for(const selector of ['#learn-rule [data-close]','#learn [data-close]'])if(await page.locator(selector).isVisible())await nativeTap(page,selector);
  await capture('cold-L81');
  // Wait for actual network fill, retaining diagnostics rather than treating the DOM slot as proof.
  for(let i=0;i<18;i++){await page.waitForTimeout(5000);const b=await native('bannerDiagnostics');record('fill-poll',{banner:b});if(b.visible&&b.loaded)break;}
  await capture('network-fill');
  await nativeTap(page,'#menu');await capture('settings');
  await nativeTap(page,'#helpers-open');await capture('helpers');
  await nativeTap(page,'#helper-return');
  if(await page.locator('#settings-done').isVisible())await nativeTap(page,'#settings-done');
  await nativeTap(page,'#menu');await nativeTap(page,'#levels-open');await capture('home-return');
  await nativeTap(page,'#home-play');await capture('game-return');
  adb('shell','input','keyevent','KEYCODE_HOME');await new Promise(r=>setTimeout(r,2000));
  adb('shell','monkey','-p',pkg,'-c','android.intent.category.LAUNCHER','1');await page.waitForTimeout(3000);await capture('foreground');
  // Respect the real 180-second cadence; a real accepted draw is the eligibility trigger.
  await page.waitForTimeout(185000);
  recording.kill('SIGINT');await new Promise(r=>setTimeout(r,1000));
  try{adb('pull','/sdcard/pf253-demo.mp4',out+'/banner-lifecycle.mp4');}catch{}
  recording=spawn('adb',['shell','screenrecord','--time-limit','180','/sdcard/pf253-demo.mp4']);
  const rect=await page.locator('#game-root').boundingBox();
  if(rect){
    // A cold A81 uses the default right/top deck. This tap is product input.
    await nativeTouch(page,rect.x+rect.width*.87,rect.y+rect.height*.12);
    await page.waitForTimeout(8000);await capture('accepted-action-after-cadence');
  }
  adb('shell','input','keyevent','KEYCODE_BACK');await page.waitForTimeout(3000);
  // Actual rewarded entry point only after a confirmed idle native presentation.
  const presentation=await native('fullscreenState');record('interstitial-return',{presentation});
  if(presentation.session==='idle'&&presentation.foreground){
    for(const outcome of ['early-dismiss','watch-to-earned']){
      if(!(await page.locator('#helpers').isVisible())){
        if(!(await page.locator('#settings').isVisible()))await nativeTap(page,'#menu');
        await nativeTap(page,'#helpers-open');
      }
      await page.waitForTimeout(500);const video=page.locator('#video-hint');
      if(!(await video.isVisible()&&await video.isEnabled())){record('rewarded-'+outcome,{status:'BLOCKED_PRODUCT_ELIGIBILITY'});continue;}
      const start=logs.length;await nativeTap(page,video);
      const waitMs=outcome==='early-dismiss'?5000:65000;
      for(let elapsed=0;elapsed<waitMs;elapsed+=1000){await page.waitForTimeout(1000);if(outcome==='watch-to-earned'&&/rewarded.*earned/.test(logs.slice(start)))break;}
      await capture('rewarded-'+outcome);adb('shell','input','keyevent','KEYCODE_BACK');await page.waitForTimeout(3000);
      record('rewarded-'+outcome+'-return',{earned:/rewarded.*earned/.test(logs.slice(start)),fullscreen:await native('fullscreenState'),status:await native('status')});
      if((await native('fullscreenState')).session!=='idle')break;
    }
  }
  // Exercise a real transport failure and automatic preload retry. Offline is
  // labelled separately from organic provider no-fill; a cached SDK creative
  // is recorded as such, never replaced with a fabricated error or reward.
  if((await native('fullscreenState')).session==='idle'){
    if(await page.locator('#helpers').isVisible())await nativeTap(page,'#helper-return');
    if(await page.locator('#settings-done').isVisible())await nativeTap(page,'#settings-done');
    adb('shell','svc','wifi','disable');adb('shell','svc','data','disable');
    const start=logs.length;await native('discardInterstitial');await native('prepareInterstitial');
    await page.waitForTimeout(50000);await capture('offline-preload');
    record('offline-actual-sdk',{observedError:/interstitial.*load_error/.test(logs.slice(start)),cachedLoad:/interstitial.*loaded/.test(logs.slice(start)),network:'ADB wifi/data disabled; not organic no-fill'});
    adb('shell','svc','wifi','enable');adb('shell','svc','data','enable');
    await page.waitForTimeout(65000);await capture('network-recovery');
    record('recovery-actual-sdk',{loaded:await native('status'),fullscreen:await native('fullscreenState'),noNewProductClick:true});
  }
  const banner=await native('bannerDiagnostics');
  const events=logs.split('\n').filter(line=>/SolitaireAds/.test(line));
  const callbackRows=events.map(line=>{const match=/^(\d+\.\d+).*SolitaireAds\s*:\s*(banner|interstitial|rewarded)\s+(\S+)\s+(\S+)(.*)$/.exec(line);return match?{epochSeconds:Number(match[1]),kind:match[2],placement:match[3],phase:match[4],detail:match[5].trim()}:undefined;}).filter(Boolean);
  writeFileSync(out+'/callbacks.json',JSON.stringify(callbackRows,null,2));
  const shown=events.some(line=>/interstitial.*shown/.test(line));
  record('result',{bannerStatus:rows.some(row=>row.banner?.visible&&row.banner?.loaded)?'OBSERVED_REAL_VIEW':'BLOCKED_PROVIDER',
    interstitialStatus:shown?'OBSERVED_REAL_CALLBACK':'BLOCKED_PROVIDER_OR_ELIGIBILITY',
    rewardedStatus:events.some(line=>/rewarded.*earned/.test(line))?'OBSERVED_EARNED':'NOT_OBSERVED',
    evidence:'Actual demo SDK. Early dismiss, watch-to-earned and real offline transport/recovery are attempted separately. Unobserved provider no-fill stays NOT_OBSERVED; mocks are separate.',banner});
} catch(error){
  try{writeFileSync(out+'/failure-device.png',execFileSync('adb',['exec-out','screencap','-p']));writeFileSync(out+'/failure-windows.txt',adb('shell','dumpsys','window','windows'));}catch{}
  record('blocked',{status:String(error).includes('BLOCKED_DEVICE')?'BLOCKED_DEVICE':'FAIL',reason:String(error)});process.exitCode=1;
}
finally {
  try{adb('shell','svc','wifi','enable');adb('shell','svc','data','enable');}catch{}
  if(recording){recording.kill('SIGINT');await new Promise(r=>setTimeout(r,1000));try{adb('pull','/sdcard/pf253-demo.mp4',out+'/demo.mp4');}catch{}}
  log.kill();if(browser)await browser.close();
}
