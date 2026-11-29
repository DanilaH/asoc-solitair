import {_android} from 'playwright';
import {execFileSync} from 'node:child_process';

/** The API35 Google image can leave its boot launcher ANR above our activity. */
export function releaseBootLauncher(record){
 const adb=(...args)=>execFileSync('adb',args,{encoding:'utf8',maxBuffer:32*1024*1024}).trim();
 const installed=adb('shell','pm','list','packages','com.google.android.apps.nexuslauncher').split(/\r?\n/);
 if(!installed.includes('package:com.google.android.apps.nexuslauncher'))return;
 adb('shell','am','force-stop','com.google.android.apps.nexuslauncher');
 record('emulator-launcher-release',{packageId:'com.google.android.apps.nexuslauncher',reason:'External Pixel Launcher ANR observed on API35 CI; release its window before app input',applicationDataUntouched:true});
}

/** Discover the actual device socket; keep failed transport diagnostics. */
export async function androidWebView(pkg,record,{nativeControls=false}={}){
 const adb=(...args)=>execFileSync('adb',args,{encoding:'utf8',maxBuffer:32*1024*1024}).trim();
 let device;
 try{
  releaseBootLauncher(record);
  [device]=await _android.devices({omitDriverInstall:!nativeControls});
  if(!device)throw Error('No authenticated emulator');
  // The official Android transport identifies itself as clank. Desktop CDP
  // sends Browser.setDownloadBehavior, which real WebView124 rejects.
  const view=await device.webView({pkg},{timeout:45000}),page=await view.page();
  // Public info() returns an actually observed Android accessibility widget.
  // Its UiObject2 lookup can observe an animating SDK screen, unlike the
  // shell dump command, which failed its global idle wait on the real video.
  if(nativeControls){await device.info({pkg,depth:0});record('native-controls-ready',{driver:'Playwright1.56.1 Android',lookup:'public AndroidDevice.info'});}
  record('webview-transport',{pid:adb('shell','pidof',pkg),transport:'Playwright Android WebView',userAgent:await page.evaluate(()=>navigator.userAgent)});
  return{contexts:()=>[page.context()],nativeInfo:selector=>device.info(selector),close:async()=>{await device.close();}};
 }catch(error){
  record('webview-transport-failure',{reason:String(error)});if(device)await device.close();
  throw Error('BLOCKED_DEVICE: real WebView recorder unavailable: '+String(error));
 }
}

export async function nativeTouch(page,x,y){
 const cdp=await page.context().newCDPSession(page);
 try{await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:1}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
 finally{await cdp.detach();}
}
export async function nativeTap(page,target){
 const locator=typeof target==='string'?page.locator(target):target;
 await locator.waitFor({state:'visible'});if(!await locator.isEnabled())throw Error('Actual Android target disabled');
 await locator.scrollIntoViewIfNeeded();const box=await locator.boundingBox();if(!box)throw Error('Actual Android target has no bounds');
 await nativeTouch(page,box.x+box.width/2,box.y+box.height/2);
}
