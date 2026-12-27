import test from 'node:test';
import assert from 'node:assert/strict';
import {createServiceRuntimeBackend} from '../src/application/demo-backend.mjs';
import {wall,room,performancePoints} from '../src/outputs/virtual-lighting/layout.mjs';
const wait=async predicate=>{for(let i=0;i<100;i++){if(predicate())return;await new Promise(r=>setTimeout(r,5));}throw Error('Timed out');};
test('service backend honours the Stage 2G port, recreates mappings and fences old submissions',async()=>{
  const starts=[],submissions=[],clears=[];let config,stops=0,seq=0;
  const client={clockUncertaintyMs:1,serviceTime:t=>t??1000,
    status:async()=>({available:true,catalogue:[{id:'work',palettes:['palette']}]}),
    start:async(c)=>{starts.push(c);config=c;},stop:async()=>{stops++;},reset:async()=>{},
    step:async()=>({diagnostics:{music:{kind:'real'}},frames:config.sessions.map(s=>({sessionId:s.id,epoch:2,evidenceAt:900,submittedAt:950+(seq++/1000),mapping:{id:s.layout.id,revision:s.layout.revision},pixels:[[1,2,3,4]]}))})};
  const backend=await createServiceRuntimeBackend({client});
  const port=backend.open();
  const spec=(layout,revision)=>({id:'A',layout,revision,points:performancePoints(layout),config:{compositionId:'work',intelligence:'classic',brightness:55},maxFps:12,
    submit:f=>submissions.push(f.mapping.id),clear:()=>clears.push(revision)});
  try{
    port.configure([spec(wall,1)]); await wait(()=>port.diagnostics().servicePhase==='ready');
    assert.equal(starts[0].sessions[0].maxFps,12);
    port.ingest({epoch:1,readEndMs:1000,firstFrame:0,pcm:new Uint8Array(4096)});
    await wait(()=>submissions.includes(wall.id));
    const next=spec(room,2);port.configure([next]);await wait(()=>port.diagnostics().servicePhase==='ready'&&starts.length===2);
    await wait(()=>submissions.includes(room.id));
    assert.ok(clears.includes(1));assert.equal(starts[1].sessions[0].layout.id,room.id);
    assert.throws(()=>port.configure([{...next,points:[]}]),/mismatched/);
    port.reset();assert.ok(clears.includes(2));
  }finally{port.close();}
  await wait(()=>stops>=3);
});
test('targeted service update retains unchanged binding and avoids restarting capture',async()=>{
  let sessions=[],starts=0,configures=0,stops=0,seq=0;
  const output=[],errors=[];
  const client={clockUncertaintyMs:1,serviceTime:t=>t??1000,status:async()=>({available:true,catalogue:[{id:'work',palettes:['palette']}]}),
    start:async c=>{starts++;sessions=c.sessions;},configure:async s=>{configures++;sessions=s;},stop:async()=>{stops++;},reset:async()=>{},
    step:async()=>({diagnostics:{music:{kind:'real'},epoch:1},frames:sessions.map(s=>({sessionId:s.id,revision:s.revision,epoch:1,evidenceAt:900,submittedAt:950+(seq++/1000),mapping:{id:s.layout.id,revision:s.layout.revision},pixels:[[1,2,3,4]]}))})};
  const backend=await createServiceRuntimeBackend({client});const port=backend.open({onError:e=>errors.push(e)});
  const spec=(id,layout,revision)=>({id,layout,revision,points:performancePoints(layout),config:{compositionId:'work',intelligence:'classic',brightness:55},maxFps:12,submit:()=>output.push(id+revision),clear:()=>{}});
  try{
    const a=spec('A',wall,1);port.configure([a,spec('B',wall,1)]);await wait(()=>output.includes('A1')&&output.includes('B1'));
    port.configure([a,spec('B',room,2)]);await wait(()=>output.includes('B2'));
    assert.equal(starts,1);assert.equal(configures,1);assert.equal(port.diagnostics().epoch,1);assert.deepEqual(errors,[]);
    const prior=output.filter(x=>x==='A1').length;await wait(()=>output.filter(x=>x==='A1').length>prior);
  }finally{port.close();}
  await wait(()=>stops>=1);
});
