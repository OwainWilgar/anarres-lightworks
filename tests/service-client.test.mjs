import test from 'node:test';
import assert from 'node:assert/strict';
import {ServiceRuntimeClient} from '../dist/index.js';
test('service client calibrates clock and preserves PCM and typed evidence over the wire',async()=>{
  const oldFetch=globalThis.fetch, seen=[];
  globalThis.fetch=async(url,options)=>{
    const data=JSON.parse(options.body),route=url.split('/').at(-1);seen.push({route,data});
    const json=body=>new Response(JSON.stringify(body),{headers:{'content-type':'application/json'}});
    if(route==='session')return json({token:'test',serviceNow:100});
    if(route==='clock')return json({serviceNow:101});
    if(route==='step')return json({frames:[{evidence:{chroma:{$lightworksArray:'Float32Array',data:[0.5,1]},bins:{$lightworksArray:'Uint8Array',data:[0,255]}}}],outputs:[],diagnostics:{}});
    return json({ok:true});
  };
  try{
    const client=new ServiceRuntimeClient();
    await client.start({delayMs:60,enhancedMusic:false,authorisedPcm:false,sessions:[]});
    const time=client.serviceTime();
    const s=await client.step([{bytes:new Uint8Array([0,255,42,128]),readEndMs:time,streamId:'test',firstFrame:0}],time);
    assert.equal(seen.filter(x=>x.route==='clock').length,3);
    assert.ok(client.clockUncertaintyMs>=0);
    assert.deepEqual(Buffer.from(seen.at(-1).data.chunks[0].pcm,'base64'),Buffer.from([0,255,42,128]));
    assert.ok(s.frames[0].evidence.chroma instanceof Float32Array);
    assert.deepEqual([...s.frames[0].evidence.chroma],[.5,1]);
    assert.ok(s.frames[0].evidence.bins instanceof Uint8Array);
    await client.stop();
  }finally{globalThis.fetch=oldFetch;}
});
