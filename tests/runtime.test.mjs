import test from 'node:test';
import assert from 'node:assert/strict';
import {LightworksRuntime,fixtureMusic,fixturePerformance,DiagnosticTarget} from '../dist/index.js';
const chunk=(end,streamId='a')=>({bytes:new Uint8Array(1920),readEndMs:end,streamId});
function setup(options={}){
  const music=fixtureMusic(),seen=[[],[]],targets=[new DiagnosticTarget(),new DiagnosticTarget()];
  let calls=0;const old=music.ingest.bind(music);music.ingest=(c)=>{calls++;return old(c);};
  const runtime=new LightworksRuntime(music,{delayMs:20,...options});
  targets.forEach((target,i)=>{const engine=fixturePerformance();const observe=engine.observe.bind(engine);
    engine.observe=e=>{seen[i].push(e.packet.projected.at);observe(e);};
    runtime.addSession({id:String(i),performance:engine,target,maxFps:30});});
  return {music,runtime,seen,targets,calls:()=>calls};
}
test('one producer feeds ordered evidence to independent sessions at a common paint time',()=>{
  const {runtime,seen,targets,calls}=setup();
  runtime.ingest(chunk(10),10);runtime.tick(25);assert.deepEqual(seen,[[],[]]);
  runtime.ingest(chunk(20),25);runtime.tick(30);
  assert.deepEqual(seen,[[10],[10]]);
  runtime.ingest(chunk(30),30);runtime.tick(50);
  assert.deepEqual(seen,[[10,20,30],[10,20,30]]);
  assert.equal(calls(),3);runtime.tick(65);
  assert.equal(targets[0].frame.evidenceAt,30);assert.equal(targets[1].frame.presentationAt,45);
  assert.equal(targets[0].frame.presentationAt,targets[1].frame.presentationAt);
  runtime.close();assert.equal(targets[0].frame,null);
});
test('actual receipt and presentation delay both gate features and attacks',()=>{
  const {runtime,music,targets}=setup();
  const push=music.ingest.bind(music);music.ingest=c=>{
    const batch=push(c);return {...batch,attacks:[{epoch:music.epoch,sequence:1,readEndMs:10,estimatedAt:5,observedAt:9,strength:.5}]};
  };
  runtime.ingest(chunk(10),25);runtime.tick(29);assert.equal(targets[0].frame,null);
  runtime.tick(30);assert.equal(targets[0].frame.evidenceAt,10);
  assert.equal(runtime.diagnostics().attacks,1);
  runtime.tick(261);assert.equal(targets[0].frame,null);
});
test('packet timestamp, sequence, attack validity and raw ingress checks',()=>{
  const {runtime,music}=setup();
  const push=music.ingest.bind(music);
  music.ingest=c=>{const b=push(c);const p=b.packets[0];return {packets:[{...p,projected:{...p.projected,at:999}},p,p],
    attacks:[{epoch:music.epoch,sequence:1,readEndMs:10,estimatedAt:4,observedAt:999,strength:1}]};};
  assert.throws(()=>runtime.ingest({...chunk(10),bytes:new Uint8Array(3)},10),/Invalid PCM/);
  runtime.ingest(chunk(10),10);
  assert.equal(runtime.diagnostics().analysed,1);assert.equal(runtime.diagnostics().invalid,4);
  assert.throws(()=>runtime.ingest(chunk(10),10),/Duplicate/);
  assert.throws(()=>runtime.tick(9),/clock regressed/);
});
test('source switches, gaps and producer epoch resets fence pending evidence and target state',()=>{
  const {runtime,targets,music}=setup();
  runtime.ingest(chunk(10),10);runtime.tick(30);assert.ok(targets[0].frame);
  const first=runtime.diagnostics().epoch;
  runtime.ingest(chunk(40),40);assert.equal(targets[0].frame,null);
  assert.ok(runtime.diagnostics().epoch>first);
  runtime.tick(60);assert.equal(targets[0].frame.evidenceAt,40);
  runtime.ingest(chunk(50,'b'),65);assert.equal(targets[0].frame,null);
  let old=runtime.diagnostics().epoch;
  music.reset();runtime.ingest(chunk(60,'b'),66);assert.ok(runtime.diagnostics().epoch>old);
  runtime.tick(80);assert.equal(targets[0].frame.evidenceAt,60);
  runtime.reset();assert.equal(targets[0].frame,null);
});
test('bounded overflow fences the producer rather than replaying stale history',()=>{
  const {runtime,targets}=setup({queueCapacity:1});
  runtime.ingest(chunk(10),10);let old=runtime.diagnostics().epoch;
  runtime.ingest(chunk(20),20);assert.ok(runtime.diagnostics().epoch>old);
  assert.equal(runtime.diagnostics().queueDepth,0);assert.equal(targets[0].frame,null);
  runtime.tick(100);assert.equal(targets[0].frame,null);
});
test('renderer exception is isolated, explicit reset recovers failed session',()=>{
  const runtime=new LightworksRuntime(fixtureMusic(),{delayMs:0});
  const a=fixturePerformance(),b=fixturePerformance(),ta=new DiagnosticTarget(),tb=new DiagnosticTarget();
  const paint=a.paint;let fail=true;a.paint=c=>{if(fail)throw Error('broken');return paint(c);};
  runtime.addSession({id:'a',performance:a,target:ta});runtime.addSession({id:'b',performance:b,target:tb});
  runtime.ingest(chunk(10),10);runtime.tick(10);
  assert.equal(ta.frame,null);assert.ok(tb.frame);assert.equal(runtime.diagnostics().sessions[0].lastError,'broken');
  fail=false;runtime.reset();runtime.ingest(chunk(20),20);runtime.tick(20);assert.ok(ta.frame);
});
test('Music exceptions fence all outputs until reset; close disallows work',()=>{
  const {runtime,music,targets}=setup({delayMs:0});
  runtime.ingest(chunk(10),10);runtime.tick(10);
  const ingest=music.ingest;music.ingest=()=>{throw Error('offline');};
  assert.throws(()=>runtime.ingest(chunk(20),20),/offline/);assert.equal(targets[0].frame,null);
  assert.equal(runtime.diagnostics().health,'error');assert.throws(()=>runtime.ingest(chunk(30),30),/unavailable/);
  music.ingest=ingest;runtime.reset();runtime.ingest(chunk(40),40);runtime.tick(40);
  assert.ok(targets[0].frame);runtime.close();assert.throws(()=>runtime.tick(50),/closed/);
});
test('independent deadline scheduler avoids quantizing 30 fps to 23 fps at PCM hop cadence',()=>{
  const {runtime}=setup({delayMs:0,gapToleranceMs:20});
  for(let i=1;i<=94;i++){const now=i*1024/48;runtime.ingest(chunk(now),now);runtime.tick(now);}
  assert.equal(runtime.diagnostics().sessions[0].fps,30);
  runtime.tick(2110);assert.ok(runtime.diagnostics().sessions[0].dropped>=2);
});
test('packets and frame observation copies cannot be mutated across sessions',()=>{
  const runtime=new LightworksRuntime(fixtureMusic(),{delayMs:0});
  const a=fixturePerformance(),b=fixturePerformance();let actual;
  a.observe=e=>{e.packet.projected.at=999;};b.observe=e=>{actual=e.packet.projected.at;};
  runtime.addSession({id:'a',performance:a,target:new DiagnosticTarget()});
  runtime.addSession({id:'b',performance:b,target:new DiagnosticTarget()});
  runtime.ingest(chunk(10),10);runtime.tick(10);assert.equal(actual,10);
});
test('late session observes latest eligible evidence; removal clears target',()=>{
  const {runtime}=setup({delayMs:0});
  runtime.ingest(chunk(10),10);runtime.tick(10);
  const target=new DiagnosticTarget();
  runtime.addSession({id:'new',target,performance:fixturePerformance()});
  runtime.tick(11);assert.equal(target.frame.evidenceAt,10);
  runtime.removeSession('new');assert.equal(target.frame,null);
});
test('Music-owned sidecar is obtained once, at actual presentation, not per session',()=>{
  const {runtime,music}=setup();const times=[];
  music.present=(packet,now)=>{times.push([packet.raw.at,now]);return {marker:1};};
  runtime.ingest(chunk(10),10);runtime.tick(20);assert.deepEqual(times,[]);
  runtime.tick(30);runtime.tick(40);assert.deepEqual(times,[[10,30]]);
  assert.equal(runtime.diagnostics().intelligenceFrames,1);
});
test('attack cues use observed time, not estimated onset, for delayed eligibility',()=>{
  const music=fixtureMusic(),push=music.ingest.bind(music);
  music.ingest=c=>{const b=push(c);return {...b,attacks:c.readEndMs===20?[{epoch:music.epoch,sequence:1,
    readEndMs:20,estimatedAt:11,observedAt:19,strength:.5}]:[]};};
  const runtime=new LightworksRuntime(music,{delayMs:10}),a=fixturePerformance(),seen=[];
  a.paint=c=>{seen.push(c.attacks.map(a=>a.estimatedAt));return {};};
  runtime.addSession({id:'a',performance:a,target:new DiagnosticTarget(),maxFps:60});
  runtime.ingest(chunk(10),10);runtime.ingest(chunk(20),20);
  runtime.tick(28);assert.deepEqual(seen,[[]]);
  runtime.tick(45);assert.deepEqual(seen,[[],[11]]);
  runtime.tick(70);assert.deepEqual(seen,[[],[11],[11]]);
  runtime.reset();runtime.tick(75);assert.deepEqual(seen,[[],[11],[11]]);
});
test('exact sample indices distinguish delivery jitter from a discontinuity',()=>{
  const {runtime,targets}=setup({delayMs:0});
  runtime.ingest({...chunk(10),firstFrame:0},10);runtime.tick(10);const epoch=runtime.diagnostics().epoch;
  runtime.ingest({...chunk(32),firstFrame:480},32);assert.equal(runtime.diagnostics().epoch,epoch);
  runtime.ingest({...chunk(42),firstFrame:1440},42);assert.ok(runtime.diagnostics().epoch>epoch);
  assert.equal(targets[0].frame,null);
});
