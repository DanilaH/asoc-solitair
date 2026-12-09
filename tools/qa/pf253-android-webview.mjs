import {_android} from 'playwright';
import {execFileSync} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
import {nativeControls as createNativeControls} from './pf253-native-controls.mjs';
import {solitairePage} from './android-opening-checks.mjs';

/** The API35 Google image can leave its boot launcher ANR above our activity. */
export function releaseBootLauncher(record){
 const adb=(...args)=>execFileSync('adb',args,{encoding:'utf8',maxBuffer:32*1024*1024}).trim();
 const installed=adb('shell','pm','list','packages','com.google.android.apps.nexuslauncher').split(/\r?\n/);
 if(!installed.includes('package:com.google.android.apps.nexuslauncher'))return;
 const focus=adb('shell','dumpsys','window').split('\n').find(line=>line.includes('mCurrentFocus='))??'';
 // A healthy launcher may own Taskbar while Android's first immersive help
 // is attaching. Do not kill it speculatively: one CI image actually crashed
 // system_server in ImmersiveModeConfirmation. Only release a focused ANR.
 if(!focus.includes('com.google.android.apps.nexuslauncher')||!/(?:Not.?Responding|ApplicationError|\bANR\b)/i.test(focus)){
  record('emulator-launcher-kept',{focusedWindow:focus.trim(),reason:'No focused launcher ANR; no system package mutation'});return;
 }
 adb('shell','am','force-stop','com.google.android.apps.nexuslauncher');
 record('emulator-launcher-release',{packageId:'com.google.android.apps.nexuslauncher',focusedWindow:focus.trim(),reason:'Actual focused launcher ANR blocks app input',applicationDataUntouched:true});
}

/** R02's first immersive launch shows a real Android SystemUI help window.
 * Accept only the observed help and its labelled button; SDK focus guards stay. */
export async function dismissImmersiveHelp(out,record){
 const adb=(...args)=>execFileSync('adb',args,{encoding:'utf8',maxBuffer:32*1024*1024,timeout:30000}).trim();
 const helpVisible=()=>adb('shell','dumpsys','window','windows').split(/(?=\s*Window #\d+ Window\{)/).some(section=>
  /^\s*Window #\d+ Window\{[^\n]*ImmersiveModeConfirmation/.test(section)&&/^\s*isVisible=true\s*$/m.test(section));
 if(!helpVisible())return;
 mkdirSync(out,{recursive:true});
 writeFileSync(out+'/system-fullscreen-help-before.png',execFileSync('adb',['exec-out','screencap','-p'],{maxBuffer:32*1024*1024,timeout:15000}));
 const path='/sdcard/r255-fullscreen-help.xml';
 let xml;
 for(let attempt=0;attempt<2;attempt++){
  try{
   adb('shell','rm','-f',path);
   adb('shell','uiautomator','dump',path);
   xml=adb('shell','cat',path);
   break;
  }catch(error){
   if(!helpVisible()){
    record('system-fullscreen-help-disappeared',{reason:'Actual window closed before its accessibility snapshot'});
    return;
   }
   if(attempt===1)throw Error('BLOCKED_DEVICE: visible fullscreen help could not be captured',{cause:error});
   await new Promise(resolve=>setTimeout(resolve,250));
  }
 }
 writeFileSync(out+'/system-fullscreen-help.xml',xml);
 if(!/text="Viewing full screen"/.test(xml)){
  if(!helpVisible()){record('system-fullscreen-help-disappeared',{reason:'Actual window closed before its accessibility snapshot; no guessed input'});return;}
  throw Error('BLOCKED_DEVICE: unknown visible SystemUI fullscreen help; no guessed dismissal');
 }
 const nodes=[...xml.matchAll(/<node\b[^>]*>/g)].map(m=>m[0]);
 // API35's framework window uses android:id/ok; the observed API36
 // SystemUI window uses com.android.systemui:id/ok. Both real XMLs are retained.
 const button=nodes.find(n=>(/package="android"/.test(n)&&/resource-id="android:id\/ok"/.test(n)||/package="com\.android\.systemui"/.test(n)&&/resource-id="com\.android\.systemui:id\/ok"/.test(n))&&/class="android\.widget\.Button"/.test(n)&&/text="Got it"/.test(n)&&/clickable="true"/.test(n)&&/enabled="true"/.test(n));
 const bounds=button&&/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(button);
 if(!bounds)throw Error('BLOCKED_DEVICE: labelled SystemUI Got it button absent');
 const x=(Number(bounds[1])+Number(bounds[3]))/2,y=(Number(bounds[2])+Number(bounds[4]))/2;
 record('actual-system-fullscreen-help',{window:'ImmersiveModeConfirmation',text:'Viewing full screen',button:'Got it',bounds:bounds.slice(1).map(Number)});
 adb('shell','input','tap',String(Math.round(x)),String(Math.round(y)));
 for(let n=0;n<30;n++){if(!helpVisible()){record('system-fullscreen-help-dismissed',{realSystemUiInput:true});return;}await new Promise(r=>setTimeout(r,100));}
 throw Error('BLOCKED_DEVICE: SystemUI fullscreen help remained after its real labelled button');
}

/** Discover the actual device socket; keep failed transport diagnostics. */
export async function androidWebView(pkg,record,{nativeControls=false,outDir='.recording/pf253-native',readyTimeout=60000,keepReminderPrompt=false}={}){
 const adb=(...args)=>execFileSync('adb',args,{encoding:'utf8',maxBuffer:32*1024*1024}).trim();
 let device,controls,controlsBootstrap=false;
 try{
  releaseBootLauncher(record);
  await dismissImmersiveHelp(outDir,record);
  [device]=await _android.devices({omitDriverInstall:true});
  if(!device)throw Error('No authenticated emulator');
  // The official Android transport identifies itself as clank. Desktop CDP
  // sends Browser.setDownloadBehavior, which real WebView124 rejects.
  const view=await device.webView({pkg},{timeout:45000});
  // Playwright returns the first target in this process. Ads may leave their
  // own pages in the same context after a configuration change.
  const attached=await view.page(),context=attached.context();
  const expires=Date.now()+readyTimeout;
  let page=solitairePage(context.pages());
  while(!page&&Date.now()<expires){
   await new Promise(resolve=>setTimeout(resolve,200));
   page=solitairePage(context.pages());
  }
  if(!page){
   const origins=context.pages().map(target=>new URL(target.url()||'about:blank').origin);
   record('webview-target-missing',{origins});
   throw Error('Solitaire localhost WebView target unavailable');
  }
  try {
    await page.waitForSelector('#app[data-ready=true]',{timeout:Math.max(1000,expires-Date.now())});
  } catch (error) {
    mkdirSync(outDir,{recursive:true});
    const shape=await Promise.race([page.evaluate(()=>({
      url:location.href,documentState:document.readyState,screen:document.querySelector('#app')?.dataset.screen,
      ready:document.querySelector('#app')?.dataset.ready,canvasCount:document.querySelectorAll('canvas').length,
      fatal:document.querySelector('.fatal:not([hidden])')?.textContent?.slice(0,250),
    })).catch(()=>undefined),new Promise(resolve=>setTimeout(()=>resolve(undefined),3000))]);
    record('webview-startup-state',{shape,focus:adb('shell','dumpsys','window').split('\n').find(line=>line.includes('mCurrentFocus='))});
    writeFileSync(outDir+'/startup-state-'+Date.now()+'.png',execFileSync('adb',['exec-out','screencap','-p'],{maxBuffer:16*1024*1024,timeout:20000}));
    throw error;
  }
  await dismissImmersiveHelp(outDir,record);
  if(!keepReminderPrompt)await dismissStartupReminder(page);
  if(nativeControls){controlsBootstrap=true;controls=await createNativeControls(pkg,outDir,record);controlsBootstrap=false;}
  record('webview-transport',{pid:adb('shell','pidof',pkg),transport:'Playwright Android WebView',userAgent:await page.evaluate(()=>navigator.userAgent)});
  return{contexts:()=>[context],nativeInfo:selector=>controls.info(selector),close:async()=>{await controls?.close();await device.close();}};
 }catch(error){
  record('webview-transport-failure',{reason:String(error)});await controls?.close();if(device)await Promise.race([device.close().catch(()=>{}),new Promise(r=>setTimeout(r,2000))]);
  throw Error((controlsBootstrap?'FAIL_RECORDING_CLIENT: native controls unavailable: ':'BLOCKED_DEVICE: real WebView recorder unavailable: ')+String(error));
 }
}

export async function nativeTouch(page,x,y){
 const cdp=await page.context().newCDPSession(page);
 try{await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:1}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
 finally{await cdp.detach();}
}
export async function nativeDrag(page, from, to) {
 const cdp=await page.context().newCDPSession(page);
 try {
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...from,id:1}]});
   for(let step=1;step<=12;step++){
     await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{
       id:1,x:from.x+(to.x-from.x)*step/12,y:from.y+(to.y-from.y)*step/12,
     }]});
     await page.waitForTimeout(20);
   }
   await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 } finally { await cdp.detach(); }
}
export async function nativeTap(page,target){
 if(typeof target!=='string'||!target.startsWith('#daily-reminder-'))await dismissStartupReminder(page);
 await tapWebView(page,target);
}

export async function dismissTreasureIntro(page) {
 const intro = page.locator('#treasure-intro[open]');
 if (!await intro.isVisible()) return false;
 const later = intro.locator('.sheet-actions [data-close]');
 await later.click({ trial: true, timeout: 10000 });
 await nativeTap(page, later);
 await intro.waitFor({ state: 'hidden', timeout: 10000 });
 return true;
}

export async function enterNativeCampaign(page) {
 const play = page.locator('#home-play');
 if (!await play.isVisible()) return;
 await dismissTreasureIntro(page);
 await nativeTap(page, play);
 await page.locator('#app[data-screen=game], #treasure-intro[open]').first().waitFor({ timeout: 15000 });
 // The intro can be presented while the first tap is in flight.
 if (await dismissTreasureIntro(page)) await nativeTap(page, play);
}

async function dismissStartupReminder(page){
 const prompt=page.locator('#daily-reminder-dialog[open]');
 if(!await prompt.isVisible())return;
 await tapWebView(page,'#daily-reminder-decline');
 await prompt.waitFor({state:'hidden',timeout:10000});
}

async function tapWebView(page,target){
 const locator=typeof target==='string'?page.locator(target):target;
 await locator.waitFor({state:'visible'});if(!await locator.isEnabled())throw Error('Actual Android target disabled');
 await locator.scrollIntoViewIfNeeded();const box=await locator.boundingBox();if(!box)throw Error('Actual Android target has no bounds');
 await nativeTouch(page,box.x+box.width/2,box.y+box.height/2);
}
