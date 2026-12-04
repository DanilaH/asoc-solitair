// Actual installed WebView + real Yandex demo SDK. No bridge mocks or synthetic rewards.
import {androidWebView,nativeTap,nativeTouch,releaseBootLauncher} from './pf253-android-webview.mjs';
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const out=process.env.ASOC_NATIVE_OUT??'.recording/pf253-native'; mkdirSync(out,{recursive:true});
const pkg=process.env.ASOC_NATIVE_PACKAGE??'com.danilah.asocsolitair.debug.azur';
const productCommit=process.env.ASOC_QA_APK_COMMIT;
// Existing product contract, src/domain/balance.ts; do not change the grant
// to fit this recorder. One earned hint receipt grants two charges.
const earnedHintCharges=2;
const captureOptions={maxBuffer:32*1024*1024};
const adb=(...args)=>execFileSync('adb',args,{...captureOptions,encoding:'utf8'}).trim();
const rows=[]; const record=(stage,data)=>{rows.push({stage,time:new Date().toISOString(),...data});writeFileSync(out+'/events.json',JSON.stringify(rows,null,2));};
const log=spawn('adb',['logcat','-v','epoch','SolitaireAds:D','Ads:D','chromium:E','AndroidRuntime:E','*:S']);
let logs='';log.stdout.on('data',data=>{logs+=data;writeFileSync(out+'/logcat.txt',logs);});
const callbackRows=()=>logs.split('\n').map(line=>{
  const m=/^\s*(\d+\.\d+).*SolitaireAds\s*:\s*(banner|interstitial|rewarded)\s+(\S+)\s+(\S+)(.*)$/.exec(line);
  return m&&/^(initialized|init_error|request|loaded|load_error|show|show_error|dismiss|earned|impression|reserved|reservation_released|discarded|foreground_recovered|receipt_pending)$/.test(m[4])?{epochSeconds:Number(m[1]),kind:m[2],placement:m[3],phase:m[4],detail:m[5].trim()}:undefined;
}).filter(Boolean);
const callback=(text,kind,phase)=>new RegExp('\\b'+kind+'\\s+\\S+\\s+'+phase+'(?:\\s|$)').test(text);
let browser,recording,recordingSegment,recordingPath;
async function startRecording(segment){
  recordingSegment=segment;recordingPath='/sdcard/pf253-'+segment+'.mp4';
  try{adb('shell','rm','-f',recordingPath);}catch{}
  recording=spawn('adb',['shell','screenrecord','--time-limit','180',recordingPath]);
  for(let i=0;i<30;i++){
    try{if(Number(adb('shell','stat','-c','%s',recordingPath))>1024){record('video-armed',{segment});return;}}catch{}
    await new Promise(r=>setTimeout(r,500));
  }
  throw Error('BLOCKED_DEVICE: actual screenrecord did not produce a frame before input');
}
async function stopRecording(){
  if(!recording)return;recording.kill('SIGINT');await new Promise(r=>setTimeout(r,1000));
  try{adb('pull',recordingPath,out+'/'+recordingSegment+'.mp4');}catch{}
  recording=undefined;
}
try {
  adb('shell','monkey','-p',pkg,'-c','android.intent.category.LAUNCHER','1');
  let pid=''; for(let i=0;i<30&&!pid;i++){try{pid=adb('shell','pidof',pkg);}catch{}if(!pid)await new Promise(r=>setTimeout(r,1000));}
  if(!pid)throw Error('BLOCKED_DEVICE: installed application did not start');
  await startRecording('banner-lifecycle');
  writeFileSync(out+'/device-before-cdp.png',execFileSync('adb',['exec-out','screencap','-p'],captureOptions));
  browser=await androidWebView(pkg,record,{nativeControls:true,outDir:out});
  const page=browser.contexts().flatMap(c=>c.pages()).find(p=>/^https?:\/\/localhost(?:[/:]|$)/.test(p.url()))??browser.contexts()[0].pages()[0];
  if(productCommit){
    const manifest=await page.evaluate(()=>fetch('/release-manifest.json').then(r=>r.json()));
    if(manifest.commit!==productCommit||manifest.packageId!==pkg||manifest.sdkMode!=='test')throw Error('Unexpected signed control APK identity');
    record('installed-product',{commit:manifest.commit,packageId:manifest.packageId,versionCode:manifest.androidVersionCode,sdkMode:manifest.sdkMode});
  }
  page.on('console',message=>{if(/^coffee\s/.test(message.text()))record('coffee-js',{message:message.text()});});
  await page.waitForSelector('#app[data-ready=true]',{timeout:60000});
  const native=(method,args={})=>page.evaluate(async({method,args})=>{
    // Use the plugin already registered by the application, never replace it.
    return await window.Capacitor.nativePromise('SolitaireAds',method,args);
  },{method,args});
  const saved=()=>page.evaluate(async()=>{const {value}=await window.Capacitor.nativePromise('SolitaireStorage','get',{key:'asoc-solitaire.save.v1'});return JSON.parse(value);});
  const deviceOnly=stage=>writeFileSync(out+'/'+stage+'-device.png',execFileSync('adb',['exec-out','screencap','-p'],captureOptions));
  const mainFocused=()=>/mCurrentFocus=.*MainActivity/.test(adb('shell','dumpsys','window'));
  const useObservedSdkControl=async()=>{
    // Strict Close/Skip semantics, actual SDK control IDs and observed
    // clickable ancestors; the complete live tree is retained for review.
    const closeText=/^(close|dismiss|skip|закрыть|пропустить)(\s+((the\s+)?(ad|ads|video)|рекламу|видео))?[.!]?$/i;
    for(const role of [{desc:closeText},{text:closeText},{res:/.*(close(?:_button|_with_padding)?|skip|button_close)$/},{observedDemoChrome:true},{observedDemoVideoAdvance:true}]){
      let control;try{control=await browser.nativeInfo({pkg,enabled:true,clickable:true,...role});}catch(error){record('native-control-query-refused',{role:Object.keys(role)[0],reason:String(error)});continue;}
      const {bounds}=control;if(control.pkg!==pkg||!bounds||bounds.width<=0||bounds.height<=0)continue;
      const focus=adb('shell','dumpsys','window').split('\n').find(l=>l.includes('mCurrentFocus='))?.trim();
      if(focus!==control.focusedWindow){record('native-control-became-stale',{reason:'focused window changed before touch'});return;}
      writeFileSync(out+'/sdk-close-control-'+Date.now()+'.json',JSON.stringify(control,null,2));
      deviceOnly('sdk-control-before-touch-'+Date.now());
      adb('shell','input','tap',String(Math.round(bounds.x+bounds.width/2)),String(Math.round(bounds.y+bounds.height/2)));
      record(role.observedDemoVideoAdvance?'observed-sdk-video-advance':'observed-sdk-close',
        {label:control.desc||control.text,resource:control.res,observation:control.observation,bounds});return;
    }
  };
  const returned=async({probeEarly=false}={})=>{
    // The real demo provider also serves multi-page video creatives. Its
    // close control may legitimately appear after the old 35-poll window.
    // Wait on the real SDK/window, never manufacture a dismissal or click
    // an anonymous creative because its close control is not available yet.
    const started=Date.now(),deadline=started+150000;let nextControlQuery=started,backAttempted=false;
    record('sdk-return-wait',{maxWallMs:150000,requires:'Actual idle native session and foreground MainActivity'});
    while(Date.now()<deadline){
      if(mainFocused()){
        const state=await native('fullscreenState');if(state.session==='idle'&&state.foreground)return state;
      }
      else if(Date.now()>=nextControlQuery){
        nextControlQuery=Date.now()+(probeEarly&&Date.now()-started<10000?1000:5000);
        try{await useObservedSdkControl();}catch(error){record('sdk-close-control-unavailable',{reason:String(error)});}
        // This observed multi-page creative has no accessible Close/Skip even
        // after two minutes. Try the real user's system Back once, only while
        // the provider Activity owns focus. SDK idle/foreground and settlement
        // checks below still decide success; never force or simulate a terminal.
        const focus=adb('shell','dumpsys','window').split('\n').find(l=>l.includes('mCurrentFocus='))??'';
        if(!backAttempted&&Date.now()-started>=120000&&focus.includes(pkg+'/com.yandex.mobile.ads.common.AdActivity')){
          backAttempted=true;deviceOnly('sdk-before-system-Back');
          adb('shell','input','keyevent','KEYCODE_BACK');
          record('actual-sdk-system-Back',{focusedWindow:focus.trim(),oneRealBack:true});
        }
      }
      await new Promise(r=>setTimeout(r,probeEarly&&Date.now()-started<10000?250:1000));
    }
    deviceOnly('sdk-return-unconfirmed');throw Error('FAIL_RECORDING_CONTROLS: actual SDK return/terminal not confirmed; input remains protected');
  };
  record('identity',{status:await native('status'),banner:await native('bannerDiagnostics')});
  const capture=async(stage)=>{
    record(stage,{banner:await native('bannerDiagnostics'),status:await native('status'),
      ui:await page.locator('#app').evaluate(el=>({screen:el.dataset.screen,teaching:el.dataset.lesson,ready:el.dataset.ready})),
      webGate:await page.locator('#banner-slot').evaluate(el=>({policy:(el).dataset.policyReason,reason:(el).dataset.bannerReason,hidden:(el).hidden,focused:document.hasFocus(),rect:el.getBoundingClientRect().toJSON()}))});
    writeFileSync(out+'/'+stage+'-device.png',execFileSync('adb',['exec-out','screencap','-p'],captureOptions));
    await page.screenshot({path:out+'/'+stage+'-webview.png'});
  };
  await capture('cold-start'); if(await page.locator('#home-play').isVisible())await nativeTap(page,'#home-play');
  await page.waitForTimeout(2500);
  for(const selector of ['#learn-rule .primary[data-lesson-close]','#learn [data-close]'])if(await page.locator(selector).isVisible())await nativeTap(page,selector);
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
  adb('shell','monkey','-p',pkg,'-c','android.intent.category.LAUNCHER','1');releaseBootLauncher(record);await page.waitForTimeout(3000);await capture('foreground');
  // An actual native display resize changes WebView/safe-area measurement;
  // a new banner width is allowed one new view/request, unlike every render.
  adb('shell','wm','size','1000x2200');await page.waitForTimeout(8000);await capture('native-resize');
  adb('shell','wm','size','reset');await page.waitForTimeout(8000);await capture('native-size-restored');
  // Respect the real 180-second cadence; a real accepted draw is the eligibility trigger.
  await page.waitForTimeout(185000);
  await stopRecording();await startRecording('coffee-sdk');
  const rect=await page.locator('#game-root').boundingBox();
  const beforeAction=await saved();
  const actionLogStart=logs.length;
  if(!rect)throw Error('FAIL_RECORDING_INPUT: actual board bounds are unavailable');
  // A cold A81 uses the default right/top deck. This tap is product input.
  await nativeTouch(page,rect.x+rect.width*.87,rect.y+rect.height*.12);
  const showDeadline=Date.now()+30000;
  while(Date.now()<showDeadline&&!callback(logs.slice(actionLogStart),'interstitial','show'))await page.waitForTimeout(200);
  if(!callback(logs.slice(actionLogStart),'interstitial','show'))throw Error('INCOMPLETE_ACTUAL_SDK_ACCEPTANCE: missing interstitial shown callback');
  // Let the Coffee creative finish or expose an actual SDK close control.
  // The bounded return check already has one late Back for an unresponsive ad.
  // The previously recorded first skip was visible before the old eight-second wait ended.
  await returned({probeEarly:true});
  for(let i=0;i<20&&!callback(logs.slice(actionLogStart),'interstitial','dismiss');i++)await page.waitForTimeout(250);
  if(!callback(logs.slice(actionLogStart),'interstitial','dismiss'))throw Error('INCOMPLETE_ACTUAL_SDK_ACCEPTANCE: missing interstitial dismiss callback');
  for(let i=0;i<20;i++){
    const b=await native('bannerDiagnostics');
    if(b.loaded&&b.visible)break;
    await page.waitForTimeout(500);
  }
  const restoredBanner=await native('bannerDiagnostics');
  record('restored-banner-after-coffee',{banner:restoredBanner});
  if(!restoredBanner.loaded||!restoredBanner.visible)throw Error('FAIL_ACTUAL_SDK_PRODUCT_RESULT: banner not restored after Coffee');
  await capture('accepted-action-after-cadence');
  const afterAction=await saved();record('accepted-action-proof',{beforeStock:beforeAction.attempt.board.stock.length,afterStock:afterAction.attempt.board.stock.length,beforeMoves:beforeAction.attempt.board.movesLeft,afterMoves:afterAction.attempt.board.movesLeft});
  if(afterAction.attempt.board.stock.length!==beforeAction.attempt.board.stock.length-1)throw Error('FAIL_RECORDING_INPUT: actual stock action was not accepted');
  await stopRecording();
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
      await startRecording('rewarded-'+outcome);
      const beforeReward=await saved(),start=logs.length;await nativeTap(page,video);
      for(let elapsed=0;elapsed<30000;elapsed+=1000){await page.waitForTimeout(1000);if(callback(logs.slice(start),'rewarded','show')||callback(logs.slice(start),'rewarded','load_error'))break;}
      const waitMs=outcome==='early-dismiss'?1000:65000;
      for(let elapsed=0;elapsed<waitMs;elapsed+=1000){await page.waitForTimeout(1000);if(outcome==='watch-to-earned'&&callback(logs.slice(start),'rewarded','earned'))break;}
      deviceOnly('rewarded-'+outcome);if(callback(logs.slice(start),'rewarded','show')||!mainFocused())adb('shell','input','keyevent','KEYCODE_BACK');await page.waitForTimeout(3000);
      await returned();const earned=callback(logs.slice(start),'rewarded','earned');let afterReward=await saved();
      for(let i=0;i<50&&afterReward.profile.hints-beforeReward.profile.hints!==(earned?earnedHintCharges:0);i++){await page.waitForTimeout(200);afterReward=await saved();}
      const hintDelta=afterReward.profile.hints-beforeReward.profile.hints;
      record('rewarded-'+outcome+'-return',{earned,hintDelta,expectedHintDelta:earned?earnedHintCharges:0,
        beforeReceipts:beforeReward.platform?.receipts?.length,afterReceipts:afterReward.platform?.receipts?.length,fullscreen:await native('fullscreenState'),status:await native('status')});
      if(hintDelta!==(earned?earnedHintCharges:0))throw Error('FAIL_ACTUAL_REWARD_SETTLEMENT: canonical hint delta disagrees with actual earned callback and existing two-charge contract');
      await capture('rewarded-'+outcome+'-returned');
      await stopRecording();
      if((await native('fullscreenState')).session!=='idle')break;
    }
  }
  // Exercise a real transport failure and automatic preload retry. Offline is
  // labelled separately from organic provider no-fill; a cached SDK creative
  // is recorded as such, never replaced with a fabricated error or reward.
  if((await native('fullscreenState')).session==='idle'){
    await startRecording('network-recovery');
    if(await page.locator('#helpers').isVisible())await nativeTap(page,'#helper-return');
    if(await page.locator('#settings-done').isVisible())await nativeTap(page,'#settings-done');
    await capture('rewarded-game-return');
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
  const callbacks=callbackRows(),shown=callback(logs,'interstitial','show');
  const result={bannerStatus:rows.some(row=>row.banner?.visible&&row.banner?.loaded)?'OBSERVED_REAL_VIEW':!callbacks.some(row=>row.kind==='banner'&&row.phase==='request')?'BLOCKED_PRODUCT_GATE_OR_LAYOUT':banner.loaded?'FAIL_NATIVE_VISIBILITY':'BLOCKED_PROVIDER_OR_TIMEOUT',
    interstitialStatus:shown?'OBSERVED_REAL_CALLBACK':events.some(line=>/interstitial.*loaded/.test(line))?'FAIL_PRODUCT_ELIGIBILITY_OR_SHOW':'BLOCKED_PROVIDER',
    coffeeStatus:callbacks.some(row=>row.kind==='interstitial'&&row.placement==='ads-break'&&row.phase==='show')?'OBSERVED_REAL_COFFEE_CALLBACK':'NOT_OBSERVED',
    rewardedStatus:callback(logs,'rewarded','earned')?'OBSERVED_EARNED':'NOT_OBSERVED',
    evidence:'Actual demo SDK. Early dismiss, watch-to-earned and real offline transport/recovery are attempted separately. Unobserved provider no-fill stays NOT_OBSERVED; mocks are separate.',banner};
  record('result',result);
  if(result.bannerStatus.startsWith('FAIL')||result.bannerStatus==='BLOCKED_PRODUCT_GATE_OR_LAYOUT'||result.interstitialStatus.startsWith('FAIL'))throw Error('FAIL_ACTUAL_SDK_PRODUCT_RESULT: '+JSON.stringify(result));
  if(result.bannerStatus!=='OBSERVED_REAL_VIEW'||result.coffeeStatus!=='OBSERVED_REAL_COFFEE_CALLBACK'||result.rewardedStatus!=='OBSERVED_EARNED')throw Error('INCOMPLETE_ACTUAL_SDK_ACCEPTANCE: real banner/Coffee/earned observation required: '+JSON.stringify(result));
} catch(error){
  try{writeFileSync(out+'/failure-device.png',execFileSync('adb',['exec-out','screencap','-p'],captureOptions));writeFileSync(out+'/failure-windows.txt',adb('shell','dumpsys','window','windows'));}catch{}
  try{writeFileSync(out+'/failure-media.txt',adb('shell','dumpsys','media.metrics'));}catch{}
  record('blocked',{status:String(error).includes('BLOCKED_DEVICE')?'BLOCKED_DEVICE':'FAIL',reason:String(error),command:error.spawnargs?.slice(0,5),code:error.code});process.exitCode=1;
}
finally {
  writeFileSync(out+'/callbacks.json',JSON.stringify(callbackRows(),null,2));
  try{adb('shell','wm','size','reset');}catch{}
  try{adb('shell','svc','wifi','enable');adb('shell','svc','data','enable');}catch{}
  await stopRecording();
  log.kill();if(browser){
    const closed=await Promise.race([browser.close().then(()=>true).catch(error=>{record('recorder-cleanup-error',{reason:String(error)});return false;}),new Promise(r=>setTimeout(()=>r(false),5000))]);
    if(!closed){record('recorder-cleanup-timeout',{gameDataUntouched:true});process.exitCode=1;}
  }
  // A recording client must not turn a completed/failed observation into a
  //25min job hang because an automation socket remained open.
  process.exit(process.exitCode??0);
}
