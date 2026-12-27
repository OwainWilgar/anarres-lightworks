// Actual pinned engines, synthetic PCM only. Never persists frames or palettes.
import assert from 'node:assert/strict';
import {loadEngines,createEngineHarness} from './engines.mjs';
import {wall,room} from '../src/outputs/virtual-lighting/index.mjs';
const engines=await loadEngines(),r=engines.repertoire;
const a={id:'A',revision:1,layout:wall,selection:r.defaultSelection('music')};
const b={id:'B',revision:1,layout:wall,selection:{...r.defaultSelection('music'),intelligence:engines.capabilities.intelligence.at(-1)}};
const h=createEngineHarness(engines,{sessions:[a,b],delayMs:60,displayOnly:true,compactOutputSummaries:true});
let frame=0;
function advance(n){for(let i=0;i<n;i++){const bytes=Buffer.alloc(4096);for(let j=0;j<1024;j++){const v=Math.round(Math.sin((frame+j)*.036)*10000);bytes.writeInt16LE(v,j*4);bytes.writeInt16LE(v,j*4+2);}const first=frame;frame+=1024;h.ingest(bytes,frame/48,frame/48,'smoke',first);h.tick(frame/48);}return h.snapshot();}
try{
  const before=advance(60);
  assert.ok(before.diagnostics.analysed>20);assert.ok(before.frames.every(f=>f?.pixels.length===250));
  const invalid={...b,revision:2,selection:{...b.selection,compositionId:'not-real'}};
  assert.throws(()=>h.configure([a,invalid]));assert.equal(h.snapshot().diagnostics.epoch,before.diagnostics.epoch);
  const ambient={id:'B',revision:3,layout:room,selection:r.defaultSelection('ambient')};
  h.configure([a,ambient]);const after=advance(30);
  assert.equal(after.diagnostics.epoch,before.diagnostics.epoch,'Shared Music must survive reconfiguration');
  assert.ok(after.diagnostics.analysed>before.diagnostics.analysed);assert.ok(after.diagnostics.sessions.find(s=>s.id==='A').frames>before.diagnostics.sessions.find(s=>s.id==='A').frames);
  assert.equal(after.frames[1].source,'ambient');assert.equal(after.frames[1].pixels.length,room.points.length);assert.equal(after.frames[1].revision,3);
  const effect=r.galleryEffects().find(e=>e.standalone);
  h.configure([a,{id:'B',revision:4,layout:room,gallery:{effectId:effect.id,brightness:45,speed:1,density:.5,color:'#31d8b6',secondary:'#6549df',white:0}}]);
  const gallery=advance(10);assert.equal(gallery.frames[1].pixels.length,room.points.length);assert.equal(gallery.frames[1].source,'ambient');
  h.reset();assert.deepEqual(h.snapshot().frames,[null,null]);
  console.log('Repertoire host PASS: musical comparison, rejected selection preserves Music, targeted ambient/gallery replacement and mapping, reset.');
}finally{h.close();}
