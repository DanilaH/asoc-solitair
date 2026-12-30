// QA only. No game build, WebView, telemetry key, or live ad unit. One genuine demo impression per pinned SDK flavor.
import assert from 'node:assert/strict';
import {execFileSync,spawn} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

const v=process.argv[2];assert.equal(v,'881');
const sdkVersion='8.8.1';
const pkg='com.danilah.qa.sdkprobe.v'+v,out='.recording/sdk-only/'+v;
const activity=pkg+'/com.danilah.qa.sdkprobe.MainActivity';
mkdirSync(out,{recursive:true});
const events=[],wait=ms=>new Promise(r=>setTimeout(r,ms));
const rec=(stage,detail={})=>{events.push({stage,ms:Date.now(),...detail});writeFileSync(out+'/events.json',JSON.stringify(events,null,2));};
const adb=(...args)=>execFileSync('adb',args,{encoding:'utf8',maxBuffer:32*1024*1024,timeout:12000}).trim();
const focus=()=>adb('shell','dumpsys','window').split('\n').find(x=>/mCurrentFocus\s*=/.test(x))?.trim()??'';
const own=f=>f.includes(activity);
const provider=f=>f.includes(pkg+'/com.yandex.mobile.ads.common.AdActivity');
const adLog=()=>adb('logcat','-d','-v','epoch','-s','QAAdsProbe:I','YandexAds:I');
const counts=()=>{const l=adLog();const c={};for(const s of ['init','loaded','load_error','show_call','show','show_error','impression','clicked','dismiss','pause','resume','focus true','focus false'])c[s]=l.split('\n').filter(x=>x.endsWith('QAAdsProbe: '+s)).length;return c;};
function shot(name){
 const b=execFileSync('adb',['exec-out','screencap','-p'],{timeout:10000,maxBuffer:20*1024*1024});
 assert.equal(b.toString('ascii',1,4),'PNG');
 writeFileSync(out+'/'+name+'.png',b);return b;
}
function verifyPng(b){
 const w=b.readUInt32BE(16),h=b.readUInt32BE(20);
 assert.equal(w,720);assert.equal(h,1392);
 const raw=execFileSync('ffmpeg',['-v','error','-threads','1','-f','image2pipe','-vcodec','png','-i','pipe:0','-frames:v','1','-f','rawvideo','-pix_fmt','rgba','-threads','1','pipe:1'],{input:b,maxBuffer:20*1024*1024,timeout:12000});
 assert.equal(raw.length,w*h*4);
 return {width:w,height:h,sha256:createHash('sha256').update(b).digest('hex')};
}
const rect=n=>{const b=n.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/);return b&&b.slice(1).map(Number);};
const nodes=xml=>[...xml.matchAll(/<node\b[^>]*>/g)].map(m=>m[0]);
const center=b=>[Math.round((b[0]+b[2])/2),Math.round((b[1]+b[3])/2)];
function snapshot(){
 const p='/sdcard/sdk-only-controls.xml';
 try{adb('shell','rm','-f',p);execFileSync('adb',['shell','uiautomator','dump',p],{timeout:5000,stdio:'ignore'});return adb('shell','cat',p);}catch{return '';}
}
function tap(b){const [x,y]=center(b);adb('shell','input','tap',String(x),String(y));}
function closeNode(xml){
 // Only unambiguous enabled, clickable native Close/Skip in the top chrome.
 // No generic Next, anonymous glyph, browser/creative CTA or guessed coordinates.
 return nodes(xml).find(n=>{
  if(!n.includes('package="'+pkg+'"')||!n.includes('enabled="true"')||!n.includes('clickable="true"'))return false;
  const labels=[...n.matchAll(/(?:text|content-desc)="([^"]*)"/g)].map(m=>m[1]);
  if(!labels.some(l=>/^(?:close(?: ad| video)?|dismiss|skip(?: ad| video)?|закрыть(?: рекламу| видео)?|пропустить(?: рекламу| видео)?)$/i.test(l)))return false;
  const b=rect(n);if(!b||b[2]<=b[0]||b[3]<=b[1])return false;
  const [x,y]=center(b);
  return y<279&&(x<180||x>540);
 });
}
async function until(fn,ms,message){const end=Date.now()+ms;while(Date.now()<end){const x=await fn();if(x)return x;await wait(250);}throw Error(message);}
let recording,providerAt=0,showAttempted=false,result='HARNESS_ENV',exit=4;
async function healthy(){
 let recovered=false;
 const end=Date.now()+30000;
 while(Date.now()<end&&!own(focus())){
  const f=focus();
  // Existing releaseBootLauncher's limited recovery: only actual focused launcher ANR.
  if(!recovered&&f.includes('com.google.android.apps.nexuslauncher')&&/(?:Not.?Responding|ApplicationError|\bANR\b)/i.test(f)){
   adb('shell','am','force-stop','com.google.android.apps.nexuslauncher');recovered=true;
   rec('launcher-anr-recovery',{focus:f,applicationDataUntouched:true});
   adb('shell','am','start','-W','-n',activity);
  }
  await wait(350);
 }
 assert(own(focus()),'HARNESS_ENV: real SDK sample Activity not focused');
 rec('healthy-target',{focus:focus(),recovered,screenshot:verifyPng(shot('healthy-focus'))});
 assert.equal(adb('shell','getprop','ro.kernel.qemu'),'1');
 assert.equal(adb('shell','getprop','ro.build.version.sdk'),'35');
 assert(adb('shell','wm size').includes('Override size: 720x1392'));
 assert(adb('shell','wm density').includes('Override density: 320'));
 await until(()=>{
  const c=counts(),l=adLog();
  if(c.load_error)throw Error('LOAD_ERROR');
  if(c.init>1)throw Error('INVALID_MULTIPLE_INITIALIZATIONS');
  return c.init===1&&l.split('\n').some(line=>line.endsWith('QAAdsProbe: sdk_version '+sdkVersion));
 },60000,'HARNESS_ENV: exact SDK init callback and library version not established');
 const node=await until(()=>{
  if(!own(focus()))return false;
  const c=counts();if(c.load_error)throw Error('LOAD_ERROR');
  if(c.loaded!==1||c.show!==0||c.show_call!==0)return false;
  return nodes(snapshot()).find(n=>n.includes('package="'+pkg+'"')&&n.includes('text="Show demo interstitial"')&&n.includes('class="android.widget.Button"')&&n.includes('enabled="true"')&&n.includes('clickable="true"')&&rect(n));
 },70000,'HARNESS_ENV: actual enabled sample button or load absent');
 const b=rect(node);const c=counts();
 assert.equal(c.show_call,0);assert.equal(c.show,0);assert.equal(c.dismiss,0);assert.equal(c.clicked,0);assert(own(focus()));
 rec('actual-show-button',{focus:focus(),sdk:sdkVersion,callbacks:c,bounds:b,screenshot:verifyPng(shot('ready-before-show'))});
 writeFileSync(out+'/ready-hierarchy.xml',snapshot());
 return b;
}
async function arm(){
 const p='/sdcard/sdk-only-'+v+'.mp4';
 adb('shell','rm','-f',p);
 recording=spawn('adb',['shell','screenrecord','--time-limit','180',p],{stdio:'ignore'});
 await until(()=>{try{return Number(adb('shell','stat','-c','%s',p))>1024;}catch{return false;}},15000,'HARNESS_ENV: recorder not armed');
 rec('video-armed');
}
async function stop(){
 if(!recording)return;
 try{recording.kill('SIGINT');await wait(1200);adb('pull','/sdcard/sdk-only-'+v+'.mp4',out+'/fullscreen.mp4');}catch(e){rec('recording-error',{error:String(e)});}
}
try{
 rec('device',{sdk:v,pkg,api:adb('shell','getprop','ro.build.version.sdk'),size:adb('shell','wm','size'),density:adb('shell','wm','density')});
 const b=await healthy();await arm();assert(own(focus()),'HARNESS_ENV: sample focus lost before Show');
 assert.equal(counts().show_call,0);assert.equal(counts().show,0);
 showAttempted=true;tap(b);rec('one-actual-show-tap',{bounds:b});
 await until(()=>{const c=counts();if(c.clicked)throw Error('INVALID_CLICK_CALLBACK');if(c.show_call>1)throw Error('INVALID_MULTIPLE_APP_SHOW_CALLS');if(c.show_error)throw Error('SDK_SHOW_ERROR');return provider(focus())&&c.show_call===1&&c.show===1;},25000,'SDK_SHOW_CALLBACK_OR_FOCUS_MISSING');
 providerAt=Date.now();rec('actual-provider-shown',{focus:focus(),callbacks:counts(),screenshot:verifyPng(shot('provider-first-focus'))});
 let backed=false,lastDump=0,lastFrame=0,n=0;const seenControls=new Set();
 while(Date.now()-providerAt<160000){
  const f=focus(),c=counts(),elapsed=Date.now()-providerAt;
  if(c.clicked){rec('invalid-click-callback',{focus:f,callbacks:c});throw Error('INVALID_CLICK_CALLBACK');}
  if(c.show_call!==1||c.show!==1||c.dismiss>1)throw Error('INVALID_CALLBACK_CARDINALITY');
  if(own(f)&&c.dismiss===1){
   assert(c.impression>=1,'SDK terminal lacked actual impression');
   rec('actual-terminal',{focus:f,callbacks:c,elapsedMs:elapsed});shot('actual-return');
   result='PASS_ACTUAL_IMPRESSION_DISMISS_AND_FOREGROUND';exit=0;break;
  }
  if(!provider(f)){
   if(f&&!own(f)&&!f.includes('mCurrentFocus=null')){rec('unexpected-window',{focus:f,callbacks:c});throw Error('INVALID_EXTERNAL_OR_UNEXPECTED_WINDOW');}
   await wait(250);continue;
  }
  if(!backed&&elapsed>=120000&&elapsed<150000&&provider(focus())){
   shot('before-real-Back');adb('shell','input','keyevent','KEYCODE_BACK');backed=true;
   rec('real-system-Back',{focus:f,elapsedMs:elapsed});await wait(500);continue;
  }
  if(elapsed-lastFrame>=3000){lastFrame=elapsed;shot('observation-'+(++n));}
  if(elapsed-lastDump>=6000&&elapsed<150000){
   lastDump=elapsed;const xml=snapshot();if(xml)writeFileSync(out+'/hierarchy-'+n+'.xml',xml);
   const node=closeNode(xml);
   const key=node&&node.match(/(?:text|content-desc)="[^"]*"/g)?.join('|')+'|'+rect(node??'')?.join(',');
   if(node&&!seenControls.has(key)&&provider(focus())){
    seenControls.add(key);shot('observed-sdk-control-'+n);rec('actual-label-close',{focus:f,node,bounds:rect(node),elapsedMs:Date.now()-providerAt});
    tap(rect(node));await wait(500);continue;
   }
  }
  await wait(250);
 }
 if(exit!==0){
  const c=counts(),f=focus();
  if(c.clicked)throw Error('INVALID_CLICK_CALLBACK');
  if(own(f)&&c.show_call===1&&c.show===1&&c.impression>=1&&c.dismiss===1){rec('actual-terminal',{focus:f,callbacks:c,elapsedMs:Date.now()-providerAt});shot('actual-return');result='PASS_ACTUAL_IMPRESSION_DISMISS_AND_FOREGROUND';exit=0;}
  else {rec('provider-terminal-unconfirmed',{elapsedMs:Date.now()-providerAt,focus:f,callbacks:c});shot('final-provider-or-game');result=provider(f)&&c.show_call===1&&c.show===1&&c.impression>=1&&c.dismiss===0?'FAIL_PROVIDER_TERMINAL':'FAIL_CALLBACK_OR_IMPRESSION_UNCONFIRMED';exit=1;}
 }
}catch(e){
 const err=String(e);
 result=err.includes('INVALID_')?'INVALID_CONTROL_OR_NAVIGATION':err.includes('HARNESS_ENV')?'HARNESS_ENV':err.includes('LOAD_ERROR')?'SDK_LOAD_ERROR':showAttempted?'SDK_SHOW_OR_CALLBACK_BLOCKED':'HARNESS_ENV';
 exit=result==='HARNESS_ENV'?4:1;
 rec('failure',{error:err,focus:focus(),callbacks:counts()});try{shot('failure');}catch{}
}finally{
 await stop();
 try{writeFileSync(out+'/logcat.txt',adLog());writeFileSync(out+'/window.txt',adb('shell','dumpsys','window','windows'));writeFileSync(out+'/media.txt',adb('shell','dumpsys','media.metrics'));}catch(e){rec('evidence-error',{error:String(e)});}
 rec('result',{result,exit,showAttempted,providerObserved:providerAt>0});process.exitCode=exit;
}
