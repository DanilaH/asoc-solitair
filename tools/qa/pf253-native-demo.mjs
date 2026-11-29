// Actual installed WebView + real Yandex demo SDK. No bridge mocks or synthetic rewards.
import { chromium } from '@playwright/test';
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
  adb('forward','tcp:9222','localabstract:webview_devtools_remote_'+pid.split(' ')[0]);
  for(let i=0;i<30;i++){try{browser=await chromium.connectOverCDP('http://127.0.0.1:9222');break;}catch{await new Promise(r=>setTimeout(r,1000));}}
  if(!browser)throw Error('BLOCKED_DEVICE: WebView CDP unavailable');
  const page=browser.contexts()[0].pages()[0];
  await page.waitForSelector('#app[data-ready=true]',{timeout:60000});
  const native=(method,args={})=>page.evaluate(async({method,args})=>{
    // Use the plugin already registered by the application, never replace it.
    return await window.Capacitor.nativePromise('SolitaireAds',method,args);
  },{method,args});
  record('identity',{status:await native('status'),banner:await native('bannerDiagnostics')});
  recording=spawn('adb',['shell','screenrecord','--time-limit','180','/sdcard/pf253-demo.mp4']);
  const capture=async(stage)=>{
    record(stage,{banner:await native('bannerDiagnostics'),status:await native('status'),
      ui:await page.locator('#app').evaluate(el=>({screen:el.dataset.screen,teaching:el.dataset.lesson,ready:el.dataset.ready}))});
    writeFileSync(out+'/'+stage+'-device.png',execFileSync('adb',['exec-out','screencap','-p']));
    await page.screenshot({path:out+'/'+stage+'-webview.png'});
  };
  await capture('cold-start'); if(await page.locator('#home-play').isVisible())await page.locator('#home-play').tap();
  await page.waitForTimeout(2500);
  for(const selector of ['#learn-rule [data-close]','#learn [data-close]'])if(await page.locator(selector).isVisible())await page.locator(selector).tap();
  await capture('cold-L81');
  // Wait for actual network fill, retaining diagnostics rather than treating the DOM slot as proof.
  for(let i=0;i<18;i++){await page.waitForTimeout(5000);const b=await native('bannerDiagnostics');record('fill-poll',{banner:b});if(b.visible&&b.loaded)break;}
  await capture('network-fill');
  await page.locator('#menu').tap();await capture('settings');
  await page.locator('#helpers-open').tap();await capture('helpers');
  await page.locator('#helper-return').tap();
  if(await page.locator('#settings-done').isVisible())await page.locator('#settings-done').tap();
  await page.locator('#menu').tap();await page.locator('#levels-open').tap();await capture('home-return');
  await page.locator('#home-play').tap();await capture('game-return');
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
    await page.touchscreen.tap(rect.x+rect.width*.87,rect.y+rect.height*.12);
    await page.waitForTimeout(8000);await capture('accepted-action-after-cadence');
  }
  adb('shell','input','keyevent','KEYCODE_BACK');await page.waitForTimeout(3000);
  // Actual rewarded entry point only after a confirmed idle native presentation.
  const presentation=await native('fullscreenState');record('interstitial-return',{presentation});
  if(presentation.session==='idle'&&presentation.foreground){
    await page.locator('#menu').tap();await page.locator('#helpers-open').tap();await page.waitForTimeout(500);
    const video=page.locator('#video-hint');
    if(await video.isVisible()&&await video.isEnabled()){await video.tap();await page.waitForTimeout(30000);await capture('rewarded-creative');adb('shell','input','keyevent','KEYCODE_BACK');await page.waitForTimeout(3000);record('rewarded-wait',{status:await native('status'),fullscreen:await native('fullscreenState')});}
  }
  const banner=await native('bannerDiagnostics');
  const events=logs.split('\n').filter(line=>/SolitaireAds/.test(line));
  const callbackRows=events.map(line=>{const match=/^(\d+\.\d+).*SolitaireAds\s*:\s*(banner|interstitial|rewarded)\s+(\S+)\s+(\S+)(.*)$/.exec(line);return match?{epochSeconds:Number(match[1]),kind:match[2],placement:match[3],phase:match[4],detail:match[5].trim()}:undefined;}).filter(Boolean);
  writeFileSync(out+'/callbacks.json',JSON.stringify(callbackRows,null,2));
  const shown=events.some(line=>/interstitial.*shown/.test(line));
  record('result',{bannerStatus:rows.some(row=>row.banner?.visible&&row.banner?.loaded)?'OBSERVED_REAL_VIEW':'BLOCKED_PROVIDER',
    interstitialStatus:shown?'OBSERVED_REAL_CALLBACK':'BLOCKED_PROVIDER_OR_ELIGIBILITY',
    rewardedStatus:events.some(line=>/rewarded.*earned/.test(line))?'OBSERVED_EARNED':'NOT_OBSERVED',
    evidence:'Actual demo SDK. Unobserved lifecycle/no-fill/reward branches remain NOT_RUN; mocks are separate.',banner});
} catch(error){record('blocked',{status:String(error).includes('BLOCKED_DEVICE')?'BLOCKED_DEVICE':'FAIL',reason:String(error)});process.exitCode=1;}
finally {
  if(recording){recording.kill('SIGINT');await new Promise(r=>setTimeout(r,1000));try{adb('pull','/sdcard/pf253-demo.mp4',out+'/demo.mp4');}catch{}}
  log.kill();if(browser)await browser.close();
}
