import assert from 'node:assert/strict';
import {loadEngines,createEngineHarness} from './engines.mjs';
const engines=await loadEngines();
const composition=engines.catalogue.find(c=>c.id==='classic-ensemble')??engines.catalogue[0];
assert.ok(composition);
const harness=createEngineHarness(engines,{strategy:'fusion',enhancedMusic:process.env.LIGHTWORKS_ENHANCED==='1',
  authorisedPcm:true,sessions:engines.capabilities.intelligence.concat(engines.capabilities.intelligence.length===1?['classic']:[]).map((intelligence,i)=>({id:'interpretation-'+i,compositionId:composition.id,intelligence,brightness:55}))});
try{
  // Deterministic non-musical broadband test signal, not a recorded track or engine fixture.
  let sample=0, seed=123;
  for(let hop=1;hop<=110;hop++){
    const bytes=Buffer.alloc(4096);
    for(let i=0;i<1024;i++,sample++){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      const value=Math.round(((seed/4294967296)*2-1)*(sample%12000<2400?16000:1200));
      bytes.writeInt16LE(value,i*4);bytes.writeInt16LE(value,i*4+2);
    }
    const at=sample/48;
    harness.ingest(bytes,at,at);
    harness.tick(at);
    if(process.env.LIGHTWORKS_ENHANCED==='1') await new Promise(r=>setTimeout(r,12));
  }
  const snapshot=harness.snapshot();
  assert.ok(snapshot.diagnostics.analysed>50);
  assert.equal(snapshot.diagnostics.analysisErrors,0);
  assert.equal(snapshot.diagnostics.invalid,0);
  if(process.env.LIGHTWORKS_ENHANCED==='1')assert.ok(snapshot.diagnostics.intelligenceFrames>20,'Expected Music-owned sidecars');
  for(const session of snapshot.diagnostics.sessions){assert.ok(session.frames>20,JSON.stringify(session));assert.equal(session.errors,0);}
  assert.ok(snapshot.outputs.every(f=>f?.pixelCount===32));
  assert.ok(snapshot.outputs.some(f=>f.peak>0));
  assert.equal(snapshot.outputs[0].evidenceAt,snapshot.outputs[1].evidenceAt);
  console.log(JSON.stringify({diagnostics:snapshot.diagnostics,outputs:snapshot.outputs.map(({score,...f})=>f)},null,2));
  harness.reset();
  assert.deepEqual(harness.snapshot().outputs,[null,null]);
  console.log('Real Music → shared evidence → two real Performance renderers → diagnostic sinks: PASS');
}finally{harness.close();}
