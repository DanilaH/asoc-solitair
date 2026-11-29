import {chromium} from '@playwright/test';
import {execFileSync} from 'node:child_process';

/** Discover the actual device socket; keep failed transport diagnostics. */
export async function androidWebView(pkg,record){
 const adb=(...args)=>execFileSync('adb',args,{encoding:'utf8'}).trim();
 let last='No WebView socket';
 for(let attempt=0;attempt<35;attempt++){
  try{
   const pid=adb('shell','pidof',pkg).split(/\s+/)[0];
   const unix=adb('shell','cat','/proc/net/unix');
   const sockets=[...new Set(unix.split('\n').map(line=>line.match(/@(\S*webview_devtools_remote\S*)/)?.[1]).filter(Boolean))];
   const socket=sockets.find(s=>s.endsWith('_'+pid))??sockets[0];
   if(!socket)throw Error('No debuggable WebView socket for app pid '+pid);
   adb('forward','tcp:9222','localabstract:'+socket);
   let version={};
   try{const response=await fetch('http://127.0.0.1:9222/json/version',{signal:AbortSignal.timeout(1500)});if(response.ok)version=await response.json();}
   catch(error){if(attempt===0)record('webview-version-discovery',{reason:String(error),fallback:'Official Android /devtools/browser websocket'});}
   record('webview-transport',{pid,socket,browser:version.Browser,protocol:version['Protocol-Version']});
   // Android WebView's browser endpoint is /devtools/browser even when its
   // /json/version omits webSocketDebuggerUrl (the official Android client
   // uses this same endpoint). Avoid desktop HTTP discovery's trailing slash.
   const endpoint=new URL(version.webSocketDebuggerUrl??'ws://127.0.0.1:9222/devtools/browser');endpoint.host='127.0.0.1:9222';
   return await chromium.connectOverCDP(endpoint.href,{timeout:5000});
  }catch(error){last=String(error);if(attempt===0||attempt===34)record('webview-transport-failure',{attempt,reason:last});}
  await new Promise(r=>setTimeout(r,1000));
 }
 throw Error('BLOCKED_DEVICE: real WebView CDP unavailable: '+last);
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
