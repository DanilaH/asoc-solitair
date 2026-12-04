// QA client for the pinned official Playwright Android driver1001.
// Its source includes a full accessibility-tree command, unlike public info()
// which returns one matching leaf. No SDK/game bridge or reward is replaced.
// Protocol: microsoft/playwright v1.56.1, InstrumentedTest.java, method tree.
import net from 'node:net';
import {execFileSync,spawn} from 'node:child_process';
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';

/** dcd actual SDK snapshot/image: Skip is an anonymous button in the thin
 * native demo-ad chrome, not an accessibility-labelled Close control. c541
 * actually advanced to page2, where that same chrome sits below the image.
 * Match only that observed layout; never select an anonymous creative/CTA. */
export function observedDemoChrome(nodes,focus,pkg){
 if(!focus.includes(pkg+'/com.yandex.mobile.ads.common.AdActivity'))throw Error('Not the actual demo SDK activity');
 const root=nodes[0],screen=root?.bounds;if(!screen?.width||!screen.height)throw Error('No actual SDK root bounds');
 const badges=nodes.filter(n=>/\[DEMO AD\]/i.test(n.text??'')&&n.bounds?.x<screen.width/2);
 const candidates=nodes.filter(n=>n.enabled&&n.originalClickable&&!n.text?.trim()&&!n.desc&&!n.res&&
  n.bounds?.x>screen.width*.8&&n.bounds.y>=screen.y&&n.bounds.y+n.bounds.height<=screen.y+screen.height&&
  n.bounds.width>8&&n.bounds.width<screen.width*.1&&n.bounds.height>8&&n.bounds.height<screen.height*.07&&
  n.bounds.width/n.bounds.height>.6&&n.bounds.width/n.bounds.height<1.5&&badges.some(badge=>{
   const parts=n.path.split('.'),other=badge.path.split('.');let common=0;while(parts[common]!==undefined&&parts[common]===other[common])common++;
   const parent=nodes.find(p=>p.path===parts.slice(0,common).join('.'));
   return parent?.bounds.width>screen.width*.8&&parent.bounds.height>0&&parent.bounds.height<screen.height*.2;
  }));
 if(!candidates.length)throw Error('Observed anonymous demo SDK chrome is absent');
 // A nested icon and its hit target are the same observed control. Refuse
 // unrelated/ambiguous candidates rather than guessing a coordinate.
 const first=candidates[0].bounds,cx=first.x+first.width/2,cy=first.y+first.height/2;
 if(candidates.some(n=>Math.abs(n.bounds.x+n.bounds.width/2-cx)>8||Math.abs(n.bounds.y+n.bounds.height/2-cy)>8))throw Error('Ambiguous demo SDK chrome controls');
 return {...candidates.sort((a,b)=>b.bounds.width*b.bounds.height-a.bounds.width*a.bounds.height)[0],
  observation:'Anonymous enabled demo SDK chrome button; actual Skip observed in dcd artifact15325474164 and c541 page2 artifact15326299980. Live tree/window/image retained; no creative/CTA selection.'};
}

/** The Azur replay's frame and live tree showed a separate next-page control
 * against the right edge of the native video, below the demo chrome. */
export function observedDemoVideoAdvance(nodes,focus,pkg){
 if(!focus.includes(pkg+'/com.yandex.mobile.ads.common.AdActivity'))throw Error('Not the actual demo SDK activity');
 const screen=nodes[0]?.bounds;
 if(!screen?.width||!screen.height)throw Error('No actual SDK root bounds');
 const byPath=new Map(nodes.map(node=>[node.path,node]));
 const under=(node,parent)=>node.path.startsWith(parent.path+'.');
 const page=nodes.find(node=>node.desc==='pageIndex: 1');
 if(!page||!nodes.some(node=>under(node,page)&&/\[DEMO AD\]/i.test(node.text??'')))throw Error('Demo video page one is absent');
 const mute=nodes.find(node=>node.enabled&&under(node,page)&&node.res===pkg+':id/video_mute_control');
 if(!mute)throw Error('Native SDK video is absent');
 const edge=screen.x+screen.width;
 const controls=nodes.filter(node=>{
  const box=node.bounds;
  if(!node.enabled||!node.originalClickable||node.text?.trim()||node.desc||node.res||!box||!under(node,page)||
   box.width<screen.width*.06||box.width>screen.width*.085||Math.abs(box.width-box.height)>8)return false;
  const rail=byPath.get(node.path.slice(0,node.path.lastIndexOf('.')));
  if(!rail?.bounds)return false;
  const video=byPath.get(rail.path.slice(0,rail.path.lastIndexOf('.')));
  if(!video?.bounds)return false;
  const videoParent=video.path.slice(0,video.path.lastIndexOf('.'));
  const muteLayer=byPath.get(mute.path.split('.').slice(0,video.path.split('.').length).join('.'));
  if(!muteLayer?.bounds||!muteLayer.path.startsWith(videoParent+'.')||
   !['x','y','width','height'].every(key=>muteLayer.bounds[key]===video.bounds[key]))return false;
  const frame=video.bounds,track=rail.bounds;
  return frame.width>screen.width*.95&&frame.width/frame.height>1.65&&frame.width/frame.height<1.9&&
   track.width<screen.width*.1&&track.x+track.width>=edge-4&&track.y===frame.y&&
   box.x+box.width>=edge-4&&box.y>=frame.y+frame.height*.15&&box.y+box.height<=frame.y+frame.height*.43;
 });
 if(controls.length!==1)throw Error('Expected one observed demo video advance control');
 return {...controls[0],observation:'Native right-edge video advance observed in Azur artifact15821755843, tree28 and failure-device.png'};
}

export async function driverProtocol(port,timeout=15000){
 const socket=net.createConnection({host:'127.0.0.1',port}),pending=new Map();let bytes=Buffer.alloc(0),sequence=0;
 const rejectAll=error=>{for(const p of pending.values()){clearTimeout(p.timer);p.reject(error);}pending.clear();};
 socket.on('error',rejectAll);socket.on('close',()=>rejectAll(Error('Native UI driver disconnected')));
 socket.on('data',chunk=>{
  bytes=Buffer.concat([bytes,chunk]);
  while(bytes.length>=4){
   const length=bytes.readUInt32BE(0);if(length>8*1024*1024){rejectAll(Error('Native UI frame exceeds8MiB'));socket.destroy();return;}
   if(bytes.length<length+4)return;
   let response;try{response=JSON.parse(bytes.subarray(4,4+length).toString());}catch(error){rejectAll(error);socket.destroy();return;}
   bytes=bytes.subarray(4+length);const p=pending.get(response.id);if(!p)continue;pending.delete(response.id);clearTimeout(p.timer);
   if(response.error)p.reject(Error(response.error));else p.resolve(response.result);
  }
 });
 await new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>{socket.destroy();reject(Error('Native UI socket connect timeout'));},5000);
  socket.once('connect',()=>{clearTimeout(timer);resolve();});socket.once('error',e=>{clearTimeout(timer);reject(e);});
 });
 return{
  request(method,params={}){if(socket.destroyed)return Promise.reject(Error('Native UI driver disconnected'));return new Promise((resolve,reject)=>{
   const id=++sequence,timer=setTimeout(()=>{pending.delete(id);reject(Error('Native UI request timeout: '+method));},timeout);
   pending.set(id,{resolve,reject,timer});const body=Buffer.from(JSON.stringify({id,method,params})),frame=Buffer.alloc(4+body.length);
   frame.writeUInt32BE(body.length);body.copy(frame,4);socket.write(frame);
  });},
  close(){rejectAll(Error('Native UI client closed'));socket.destroy();},
 };
}

export async function nativeControls(pkg,out,record){
 const adb=(...args)=>execFileSync('adb',args,{encoding:'utf8',maxBuffer:32*1024*1024,timeout:30000}).trim();
 const cache=join(process.env.PLAYWRIGHT_BROWSERS_PATH||join(homedir(),'.cache','ms-playwright'),'android-1001');
 const provenance=[];let processHandle,peer,port,log='',snapshotNumber=0,cached,at=0;
 const stop=async()=>{
  peer?.close();if(port)try{adb('forward','--remove','tcp:'+port);}catch{}
  try{adb('shell','am','force-stop','com.microsoft.playwright.androiddriver');}catch{}
  processHandle?.kill('SIGTERM');
 };
 try{
  try{adb('shell','am','force-stop','com.microsoft.playwright.androiddriver');}catch{}
  for(const name of ['android-driver-target.apk','android-driver.apk']){
   const path=join(cache,name);if(!existsSync(path))throw Error('Official Android recording driver missing: '+name);
   const data=readFileSync(path);provenance.push({name,sha256:createHash('sha256').update(data).digest('hex'),bytes:data.length});
   const result=adb('install','-r','-t',path);if(!result.includes('Success'))throw Error('Recording driver installation failed: '+result);
  }
  writeFileSync(out+'/ui-driver-provenance.json',JSON.stringify({version:'Playwright1.56.1/android1001',files:provenance},null,2));
  processHandle=spawn('adb',['shell','am','instrument','-w','com.microsoft.playwright.androiddriver.test/androidx.test.runner.AndroidJUnitRunner']);
  const append=data=>{log+=data;writeFileSync(out+'/ui-driver-instrumentation.txt',log);};processHandle.stdout.on('data',append);processHandle.stderr.on('data',append);
  let ready=false;for(let i=0;i<40;i++){
   if(adb('shell','cat','/proc/net/unix').includes('@playwright_android_driver_socket')){ready=true;break;}
   if(processHandle.exitCode!==null)throw Error('Recording instrumentation exited before its socket');
   await new Promise(r=>setTimeout(r,250));
  }
  if(!ready)throw Error('Recording driver socket unavailable after10s; see instrumentation log');
  port=Number(adb('forward','tcp:0','localabstract:playwright_android_driver_socket'));if(!port)throw Error('Native UI port unavailable');
  peer=await driverProtocol(port);
  const snapshot=async()=>{
   const focus=adb('shell','dumpsys','window').split('\n').find(l=>l.includes('mCurrentFocus='))??'';
   const match=/\bu\d+\s+([^\s/]+)\/[^\s}]+/.exec(focus);
   if(match?.[1]!==pkg)throw Error('Native control refused: focused window is not the game/SDK package');
   const root=await peer.request('tree');if(!root?.bounds)throw Error('Actual native accessibility tree is absent');
   const nodes=[];
   const walk=(node,ancestors=[],path='0')=>{
    const parent=ancestors.find(p=>p.clickable&&p.enabled&&p.bounds?.width*p.bounds?.height<root.bounds.width*root.bounds.height/4);
    const bounds=node.bounds,enabled=node.enabled&&ancestors.every(p=>p.enabled);
    nodes.push({...node,children:undefined,path,pkg:match[1],focusedWindow:focus.trim(),packageEvidence:'actual focused activity; driver tree omits leaf package',
     enabled,originalClickable:node.clickable,clickable:Boolean(node.clickable||parent),clickableAncestor:!node.clickable&&parent?parent.bounds:undefined,bounds});
    for(const [i,child]of(node.children??[]).entries())walk(child,[node,...ancestors],path+'.'+i);
   };walk(root);
   writeFileSync(out+'/native-ui-'+(++snapshotNumber)+'.json',JSON.stringify({focus,root,nodes},null,2));
   cached=nodes;at=Date.now();return nodes;
  };
  await snapshot();record('native-controls-ready',{driver:'official Playwright1.56.1/android1001',lookup:'actual full accessibility tree; owned bounded transport',nodes:cached.length});
  return{
   async info(selector){
    const nodes=cached&&Date.now()-at<1500?cached:await snapshot();
    if(selector.observedDemoChrome)return observedDemoChrome(nodes,nodes[0].focusedWindow,pkg);
    if(selector.observedDemoVideoAdvance)return observedDemoVideoAdvance(nodes,nodes[0].focusedWindow,pkg);
    const match=(value,pattern)=>{if(pattern===undefined)return true;if(pattern instanceof RegExp){pattern.lastIndex=0;return pattern.test(value??'');}return value===pattern;};
    const found=nodes.find(n=>n.pkg===selector.pkg&&n.enabled&&n.bounds?.width>0&&n.bounds?.height>0&&
     (selector.clickable===undefined||n.clickable===selector.clickable)&&match(n.desc,selector.desc)&&match(n.res,selector.res)&&match(n.text,selector.text));
    if(!found)throw Error('No actual enabled native control matched; full snapshot retained');return found;
   },close:stop,
  };
 }catch(error){record('native-controls-failure',{reason:String(error)});await stop();throw error;}
}
