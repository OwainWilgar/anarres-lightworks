// Controlled timestamps isolate execution/transport differences from wall-clock jitter.
// No generated musical work, upstream edits, or physical output.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createEngineHarness,loadEngines} from './engines.mjs';
import {physicalWall} from '../src/outputs/virtual-lighting/layout.mjs';
import {encodeFrames,decodeFrames} from '../dist/integrations/wire.js';
import {frameForLayout} from '../src/demo/runtime-port.mjs';
import {adaptPerformanceFrame} from '../src/outputs/virtual-lighting/frame.mjs';
const engines=await loadEngines();
const ids=['expressive-ensemble','expressive-evolved','expressive-flow'];
const sessions=ids.map(id=>({id,revision:1,layout:physicalWall,maxFps:60,
  selection:{source:'music',compositionId:id,intelligence:'classic',brightness:100}}));
const options={sessions,enhancedMusic:false,authorisedPcm:false};
const full=createEngineHarness(engines,options),compact=createEngineHarness(engines,{...options,displayOnly:true,realtime:true});
const hashes=ids.map(()=>createHash('sha256')),last=ids.map(()=>-1),counts=ids.map(()=>0);
let sample=0,seed=31337,serial=0;
try{
  for(let at=0;at<=3000;at+=4){
    while((sample+1024)/48<=at){
      const first=sample,pcm=Buffer.alloc(4096);
      for(let i=0;i<1024;i++,sample++){
        seed=(Math.imul(seed,1664525)+1013904223)>>>0;
        const v=Math.round((seed/4294967296*2-1)*(sample%16000<2500?18000:900));
        pcm.writeInt16LE(v,i*4);pcm.writeInt16LE(v,i*4+2);
      }
      for(const h of [full,compact])h.ingest(pcm,sample/48,at,'same-diagnostic-source',first);
    }
    for(const h of [full,compact])h.advance(at);
    const expected=full.frames(),actual=decodeFrames(encodeFrames(compact.frames(),++serial,at)).frames;
    actual.forEach((f,i)=>{
      const e=expected[i];if(!e){assert.equal(f,null);return;}
      assert.ok(f);
      for(const key of ['sessionId','revision','epoch','mapping','evidenceAt','presentationAt','submittedAt'])assert.deepEqual(f[key],e[key],key);
      assert.deepEqual(f.pixels,e.pixels);
      assert.deepEqual([...f.rgbw],e.pixels.flat());
      assert.deepEqual(adaptPerformanceFrame(frameForLayout(f,physicalWall,ids[i]),physicalWall).pixels,e.pixels);
      if(f.sequence!==last[i]){last[i]=f.sequence;counts[i]++;hashes[i].update(Buffer.from(f.rgbw));}
    });
  }
  const a=full.diagnostics(),b=compact.diagnostics();
  assert.equal(a.analysed,b.analysed);assert.equal(a.epoch,b.epoch);assert.equal(b.analysisErrors,0);
  b.sessions.forEach((s,i)=>{assert.equal(s.errors,0);assert.equal(s.frames,a.sessions[i].frames);assert.equal(s.frames,counts[i]);assert.ok(s.frames>160);});
  console.log(JSON.stringify({analysed:b.analysed,epochs:b.epoch,geometry:physicalWall.id,
    evaluations:counts,hashes:Object.fromEntries(ids.map((id,i)=>[id,hashes[i].digest('hex')]))},null,2));
}finally{full.close();compact.close();}
