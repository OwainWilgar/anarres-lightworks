import test from 'node:test';
import assert from 'node:assert/strict';
import {virtualLightingTarget,nativeArtTarget,browserAudioCallbacks,LightworksRuntime,fixtureMusic} from '../dist/index.js';
test('BrowserAudio callback normalizes the existing PCM block contract and fences discontinuity',()=>{
  const runtime=new LightworksRuntime(fixtureMusic());
  const callbacks=browserAudioCallbacks(runtime,'controller',()=>30);
  callbacks.onPcm({format:'pcm-s16le-stereo-48k',sampleRate:48000,channels:2,epoch:1,firstFrame:0,readEndMs:30,pcm:new Uint8Array(4096)});
  assert.equal(runtime.diagnostics().analysed,1);callbacks.onDiscontinuity();assert.equal(runtime.diagnostics().queueDepth,0);
});
const frame={sessionId:'s',epoch:1,evidenceAt:10,evidence:{at:10},presentationAt:20,submittedAt:30,pixels:[[1,2,3,4]],score:{at:10},metadata:{resolvedPalette:{id:'p'},colourPlan:{paletteId:'p'}}};
test('virtual lighting wrapper preserves frame order, group and mapping identity',()=>{
  const layout={id:'wall',revision:'r1',points:[{}]},seen=[];
  const t=virtualLightingTarget({setFrame:f=>seen.push(f),setLayout:l=>seen.push(l),dispose:()=>seen.push('closed')},layout,'effect');
  t.submit(frame);assert.deepEqual(seen[0],{at:20,groupId:'wall',mappingRevision:'r1',effectId:'effect',pixels:[[1,2,3,4]]});
  assert.throws(()=>t.submit({...frame,pixels:[]}),/mapping mismatch/);t.clear(2);t.close();assert.deepEqual(seen.slice(1),[layout,'closed']);
});
test('native art wrapper delegates palette and retains the original score/evidence clock',()=>{
  let input,opts,cleared=false;
  const t=nativeArtTarget({render:(i,o)=>{input=i;opts=o;return true;},clear:()=>{cleared=true;},dispose(){}},
   (p,c)=>{assert.equal(p.id,c.paletteId);return ['#abcabc'];},{look:'filigree'});
  t.submit(frame);assert.deepEqual(input,{score:{at:10},evidence:{at:10},at:20});assert.deepEqual(opts,{look:'filigree',palette:['#abcabc']});
  t.clear(2);assert.ok(cleared);
});
