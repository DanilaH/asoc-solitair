import {test} from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import {driverProtocol, observedDemoVideoAdvance} from '../../tools/qa/pf253-native-controls.mjs';
const frame=value=>{const body=Buffer.from(JSON.stringify(value)),buffer=Buffer.alloc(4+body.length);buffer.writeUInt32BE(body.length);body.copy(buffer,4);return buffer;};
async function fixture(t,onRequest,timeout=1000){
 const server=net.createServer(socket=>{
  let pending=Buffer.alloc(0);socket.on('data',chunk=>{pending=Buffer.concat([pending,chunk]);while(pending.length>=4&&pending.length>=4+pending.readUInt32BE(0)){
   const length=pending.readUInt32BE(0),request=JSON.parse(pending.subarray(4,4+length));pending=pending.subarray(4+length);onRequest(request,socket);
  }});
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const peer=await driverProtocol(server.address().port,timeout);
 t.after(async()=>{peer.close();await new Promise(resolve=>server.close(resolve));});return peer;
}
test('Android UI protocol reassembles a fragmented UTF8 tree frame',async t=>{
 const root={desc:'Закрыть',bounds:{x:990,y:100,width:60,height:60},children:[{text:'Пропустить'}]};
 const peer=await fixture(t,(request,socket)=>{assert.equal(request.method,'tree');const data=frame({id:request.id,result:root});socket.write(data.subarray(0,2));setImmediate(()=>socket.write(data.subarray(2)));});
 assert.deepEqual(await peer.request('tree'),root);
});
test('Android UI protocol correlates coalesced reverse-order replies and SDK-reader errors',async t=>{
 const queued=[];const peer=await fixture(t,(request,socket)=>{queued.push(request);if(queued.length===2)socket.write(Buffer.concat([frame({id:queued[1].id,error:'No live node'}),frame({id:queued[0].id,result:{bounds:{width:1080,height:2400}}})]));});
 const first=peer.request('tree'),second=peer.request('info');await assert.rejects(second,/No live node/);assert.equal((await first).bounds.width,1080);
});
test('Android UI protocol bounds silence and rejects requests after explicit teardown',async t=>{
 const peer=await fixture(t,()=>{},25);await assert.rejects(peer.request('tree'),/timeout/);peer.close();await assert.rejects(peer.request('tree'),/disconnected/);
});

test('actual anonymous demo Skip selection is restricted to one native chrome target, excluding metadata and download CTA',async()=>{
 const {observedDemoChrome}=await import('../../tools/qa/pf253-native-controls.mjs');
 const pkg='com.danilah.asocsolitair.debug.azur',focus='mCurrentFocus=Window{41a515d u0 '+pkg+'/com.yandex.mobile.ads.common.AdActivity}';
 // Minimal shape of the actual dcd tree/image, artifact15325474164. These
 // bounds are evidence input to this test, never runtime tap coordinates.
 const node=(path,bounds,extra={})=>({path,bounds,enabled:true,originalClickable:true,...extra});
 const nodes=[node('0',{x:0,y:0,width:1080,height:2400},{originalClickable:false}),
  node('0.1',{x:0,y:167,width:1080,height:105},{originalClickable:false}),
  node('0.1.0',{x:58,y:207,width:261,height:24},{text:'[DEMO AD] РЕКЛАМА · 16+'}),
  node('0.1.1',{x:303,y:177,width:84,height:84}),
  node('0.1.2',{x:977,y:182,width:74,height:74}),
  node('0.1.2.0',{x:990,y:195,width:47,height:47}),
  node('0.2',{x:625,y:2061,width:392,height:152},{text:'Скачать'})];
 assert.equal(observedDemoChrome(nodes,focus,pkg).path,'0.1.2');
 // c541 successfully skipped page1. Its real page2 has the same thin chrome
 // below the advertiser image (y1230), still separate from the Download CTA.
 const page2=nodes.map(n=>n.path.startsWith('0.1')?{...n,bounds:{...n.bounds,y:n.bounds.y+1048}}:n);
 assert.equal(observedDemoChrome(page2,focus,pkg).path,'0.1.2');
 assert.throws(()=>observedDemoChrome(nodes,focus.replace('com.yandex.mobile.ads.common.AdActivity','MainActivity'),pkg),/activity/);
 assert.throws(()=>observedDemoChrome(nodes.filter(n=>!n.text?.includes('[DEMO AD]')),focus,pkg),/absent/);
 assert.throws(()=>observedDemoChrome(nodes.filter(n=>!n.path.startsWith('0.1.2')),focus,pkg),/absent/);
 assert.throws(()=>observedDemoChrome([...nodes,node('0.1.3',{x:890,y:182,width:74,height:74})],focus,pkg),/Ambiguous/);
});

test('observed right-edge control matches only the native demo video rail',()=>{
 const pkg='com.danilah.asocsolitair.debug.azur';
 const focus=`mCurrentFocus=Window{13101f4 u0 ${pkg}/com.yandex.mobile.ads.common.AdActivity}`;
 const node=(path,x,y,width,height,extra={})=>({path,bounds:{x,y,width,height},enabled:true,...extra});
 const nodes=[node('0',0,0,1080,2400),node('0.0',0,0,1080,2400,{desc:'pageIndex: 1'}),
  node('0.0.0',58,207,261,24,{text:'[DEMO AD] РЕКЛАМА · 16+'}),node('0.0.1',0,136,1080,2201),
  node('0.0.1.0',0,933,1079,606),node('0.0.1.0.0',26,1402,84,84,{res:pkg+':id/video_mute_control',originalClickable:true}),
  node('0.0.1.1',0,933,1079,606),node('0.0.1.1.0',995,933,84,263),
  node('0.0.1.1.0.0',1005,1075,74,74,{originalClickable:true}),node('0.0.1.1.0.1',1021,1085,53,53,{originalClickable:true}),
  node('0.0.2',625,2061,392,152,{text:'Скачать',originalClickable:true})];
 assert.equal(observedDemoVideoAdvance(nodes,focus,pkg).path,'0.0.1.1.0.0');
 assert.throws(()=>observedDemoVideoAdvance(nodes.filter(entry=>!entry.res),focus,pkg),/video is absent/);
 assert.throws(()=>observedDemoVideoAdvance(nodes.filter(entry=>entry.path!=='0.0.1.1.0.0'),focus,pkg),/Expected one/);
 assert.throws(()=>observedDemoVideoAdvance([...nodes,node('0.0.1.1.0.2',1005,1085,74,74,{originalClickable:true})],focus,pkg),/Expected one/);
 assert.throws(()=>observedDemoVideoAdvance(nodes,focus.replace(pkg,'com.example.external'),pkg),/activity/);
});
