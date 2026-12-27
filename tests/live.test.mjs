import test from 'node:test';
import assert from 'node:assert/strict';
import {LiveLightworks} from '../src/application/live.mjs';
const layout={id:'wall',revision:'v1'};
const config={sessions:[{id:'A'}]};
const block=(firstFrame=0)=>({epoch:1,firstFrame,readEndMs:1000,pcm:new Uint8Array(4096)});
const frame={sessionId:'A',epoch:1,evidenceAt:950,submittedAt:980,mapping:layout,pixels:[[1,2,3,4]]};
function setup(){
  let now=1000, release,submits=[],clears=[],resets=0, input=[];
  const client={clockUncertaintyMs:5,serviceTime:t=>t??now,start:async()=>{},stop:async()=>{},reset:async()=>{resets++;},
    step:chunks=>{input=chunks;return new Promise(r=>{release=r;});}};
  const live=new LiveLightworks({client});
  return {live,client,submits,clears,get resets(){return resets;},get input(){return input;},set now(t){now=t;},
    binding:{id:'A',layout,target:{submit:f=>submits.push(f),clear:e=>clears.push(e)}},
    release:frames=>release({frames,diagnostics:{}})};
}
test('discontinuity fences an in-flight service reply; next step resets before sending PCM',async()=>{
  const s=setup(); await s.live.prepare(config,[s.binding]);clearInterval(s.live.timer);
  s.live.ingest(block());const first=s.live.step(s.live.generation);await Promise.resolve();
  assert.equal(s.resets,1);assert.equal(s.input.length,1);
  s.live.fence();s.release([frame]);await first;assert.equal(s.submits.length,0);
  s.live.ingest(block(1024));const second=s.live.step(s.live.generation);await Promise.resolve();
  assert.equal(s.resets,2);assert.equal(s.input[0].firstFrame,1024);
  s.release([frame]);await second;assert.equal(s.submits.length,1);
  await s.live.dispose();assert.ok(s.clears.length>=3);
});
test('overflow bounds transport, stale replies do not paint and local watchdog clears',async()=>{
  const s=setup();await s.live.prepare(config,[s.binding]);clearInterval(s.live.timer);
  for(let i=0;i<7;i++)s.live.ingest(block(i*1024));
  assert.equal(s.live.queue.length,1);assert.equal(s.live.transportDrops,6);
  const first=s.live.step(s.live.generation);await Promise.resolve();s.release([frame]);await first;
  assert.equal(s.submits.length,1);s.now=1300;s.live.pump();assert.equal(s.live.lastFrame.size,0);
  await Promise.resolve();s.release([frame]);await s.live.job;assert.equal(s.submits.length,1);
  await s.live.dispose();
});
test('output failure is isolated and quarantined until a source boundary',async()=>{
  const s=setup();const bad={id:'B',layout,target:{submit(){throw Error('canvas lost');},clear(){}}};
  await s.live.prepare({sessions:[{id:'A'},{id:'B'}]},[s.binding,bad]);clearInterval(s.live.timer);
  const first=s.live.step(s.live.generation);await Promise.resolve();s.release([{...frame,sessionId:'B'},frame]);await first;
  assert.equal(s.submits.length,1);assert.equal(s.live.targetErrors.get('B'),'canvas lost');
  s.live.fence();assert.equal(s.live.targetErrors.size,0);await s.live.dispose();
});
