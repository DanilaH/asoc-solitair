import {_android} from 'playwright';
import {execFileSync} from 'node:child_process';

/** Discover the actual device socket; keep failed transport diagnostics. */
export async function androidWebView(pkg,record){
 const adb=(...args)=>execFileSync('adb',args,{encoding:'utf8'}).trim();
 let device;
 try{
  [device]=await _android.devices({omitDriverInstall:true});
  if(!device)throw Error('No authenticated emulator');
  // The official Android transport identifies itself as clank. Desktop CDP
  // sends Browser.setDownloadBehavior, which real WebView124 rejects.
  const view=await device.webView({pkg},{timeout:45000}),page=await view.page();
  record('webview-transport',{pid:adb('shell','pidof',pkg),transport:'Playwright Android WebView',userAgent:await page.evaluate(()=>navigator.userAgent)});
  return{contexts:()=>[page.context()],close:async()=>{await device.close();}};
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
