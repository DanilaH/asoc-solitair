import {test} from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import {driverProtocol} from '../../tools/qa/pf253-native-controls.mjs';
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
