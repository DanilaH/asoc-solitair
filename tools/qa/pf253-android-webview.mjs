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
   const response=await fetch('http://127.0.0.1:9222/json/version',{signal:AbortSignal.timeout(4000)});
   const version=await response.json();
   record('webview-transport',{pid,socket,browser:version.Browser,protocol:version['Protocol-Version']});
   const raw=version.webSocketDebuggerUrl;
   const endpoint=raw?new URL(raw):undefined;if(endpoint)endpoint.host='127.0.0.1:9222';
   return await chromium.connectOverCDP(endpoint?.href??'http://127.0.0.1:9222',{timeout:5000});
  }catch(error){last=String(error);if(attempt===0||attempt===34)record('webview-transport-failure',{attempt,reason:last});}
  await new Promise(r=>setTimeout(r,1000));
 }
 throw Error('BLOCKED_DEVICE: real WebView CDP unavailable: '+last);
}
