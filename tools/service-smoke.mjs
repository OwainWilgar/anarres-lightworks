import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
const port=4191,base='http://127.0.0.1:'+port;
const server=spawn(process.execPath,['tools/server.mjs'],{env:{...process.env,PORT:String(port),NODE_USE_ENV_PROXY:'0'},stdio:['ignore','pipe','inherit']});
let token;
const post=async(path,body,origin=base)=>fetch(base+'/api/'+path,{method:'POST',headers:{'content-type':'application/json',origin},body:JSON.stringify(body)});
try{
  await new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>reject(Error('Server startup timed out')),5000);
    server.stdout.on('data',buf=>{if(buf.toString().includes('Lightworks:')){clearTimeout(timeout);resolve();}});
    server.once('exit',code=>{clearTimeout(timeout);reject(Error('Server exited '+code));});
  });
  const status=await (await fetch(base+'/api/status')).json();assert.ok(status.available);assert.ok(status.catalogue.length>0);
  assert.equal((await fetch(base+'/')).status,200);
  assert.equal((await fetch(base+'/dist/app.js')).status,200);
  assert.equal((await fetch(base+'/package.json')).status,404);
  const config={delayMs:60,enhancedMusic:false,authorisedPcm:true,sessions:['classic','enhanced'].map(intelligence=>({id:intelligence,intelligence,compositionId:'classic-ensemble',brightness:55}))};
  assert.equal((await post('session',config,'https://example.org')).status,403);
  const rr=await post('session',config);assert.equal(rr.status,200);({token}=await rr.json());
  let sample=0,seed=123;
  const origin=performance.now();
  let snapshot;
  for(let i=0;i<60;i++){
    await new Promise(r=>setTimeout(r,22));
    const now=performance.now()-origin,chunks=[];
    while((sample+1024)/48<=now&&chunks.length<6){
      const b=Buffer.alloc(4096);
      for(let j=0;j<1024;j++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const v=Math.round((seed/4294967296*2-1)*12000);b.writeInt16LE(v,j*4);b.writeInt16LE(v,j*4+2);}
      sample+=1024;chunks.push({bytes:[...b],readEndMs:sample/48,streamId:'test'});
    }
    const x=await post('step',{token,now,chunks});assert.equal(x.status,200);snapshot=await x.json();
  }
  assert.ok(snapshot.diagnostics.analysed>20);assert.ok(snapshot.frames.every(f=>f?.pixels.length===32));
  assert.equal(snapshot.frames[0].evidenceAt,snapshot.frames[1].evidenceAt);
  assert.equal((await post('reset',{token})).status,200);
  console.log('HTTP service: PASS',snapshot.diagnostics.analysed,'analysed;',snapshot.diagnostics.sessions.map(s=>s.frames),'frames; cross-origin rejected');
}finally{
  if(token)await post('stop',{token}).catch(()=>{});
  server.kill();
}
